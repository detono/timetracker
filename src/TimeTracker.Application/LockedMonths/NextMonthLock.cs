using MediatR;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Application.HoursOverview;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.LockedMonths;

/// <param name="LocksOn">The last day to complete the month. An employer locks it; this locks nothing.</param>
/// <param name="MissingDays">The caller's workdays so far, before today, with nothing logged.</param>
public record NextMonthLockDto(int Year, int Month, DateOnly LocksOn, IReadOnlyList<DateOnly> MissingDays);

/// <param name="Next">Null when there's nothing to remind the caller of.</param>
public record MonthLockInfoDto(NextMonthLockDto? Next);

/// <summary>The month the company locks next, and what the caller still has to log in it.</summary>
/// <param name="Today">The caller's date; the server's (UTC) when left out.</param>
public record GetNextMonthLockQuery(DateOnly? Today) : IRequest<Result<MonthLockInfoDto>>;

public class GetNextMonthLockQueryHandler(
    IUnitOfWork unitOfWork, ICurrentUserService currentUser, IDateTimeProvider clock, HoursOverviewLoader loader
) : IRequestHandler<GetNextMonthLockQuery, Result<MonthLockInfoDto>> {
    public async Task<Result<MonthLockInfoDto>> Handle(GetNextMonthLockQuery request, CancellationToken cancellationToken) {
        var nothing = Result<MonthLockInfoDto>.Success(new MonthLockInfoDto(null));
        var user = await unitOfWork.Users.GetByIdAsync(currentUser.UserId, cancellationToken);
        var tenant = currentUser.TenantId is { } tenantId
            ? await unitOfWork.Tenants.GetByIdAsync(tenantId, cancellationToken)
            : null;
        if (user is not { TracksHours: true } || tenant?.MonthLockDay is not { } lockDay) {
            return nothing;
        }

        var today = request.Today ?? clock.TodayUtc;
        var locked = (await unitOfWork.LockedMonths.GetAllAsync(cancellationToken)).Select(m => (m.Year, m.Month)).ToHashSet();
        if (NextMonthLock.Find(lockDay, today, locked) is not { } next) {
            return nothing;
        }

        // As of the month's end, so in January the loader still reads December's year.
        var lastDay = new DateOnly(next.Year, next.Month, 1).AddMonths(1).AddDays(-1);
        var asOf = lastDay < today ? lastDay : today;
        var person = (await loader.LoadAsync(new[] { user }, asOf, cancellationToken))[0];
        var holidays = await loader.HolidaysAsync(asOf, cancellationToken);
        var missing = NextMonthLock.MissingDays(
            next.Year, next.Month, today, HoursOverviewCalculator.CountFrom(user, person.Entries), person.Schedule,
            person.Entries.Select(e => e.WorkDate).ToHashSet(), holidays.Keys.ToHashSet());

        return Result<MonthLockInfoDto>.Success(new MonthLockInfoDto(
            new NextMonthLockDto(next.Year, next.Month, next.LocksOn, missing)));
    }
}

/// <summary>When which month locks, by the company's rule "day N of the month after".</summary>
public static class NextMonthLock {
    /// <summary>
    /// Last month while its lock day hasn't passed, else this month; a month that was locked
    /// early is skipped. Null when there's none left.
    /// </summary>
    public static (int Year, int Month, DateOnly LocksOn)? Find(
        int lockDay, DateOnly today, IReadOnlySet<(int Year, int Month)> locked
    ) {
        var thisMonth = new DateOnly(today.Year, today.Month, 1);
        foreach (var month in new[] { thisMonth.AddMonths(-1), thisMonth }) {
            var locksOn = month.AddMonths(1).AddDays(lockDay - 1);
            if (today <= locksOn && !locked.Contains((month.Year, month.Month))) {
                return (month.Year, month.Month, locksOn);
            }
        }

        return null;
    }

    /// <summary>Workdays of the month before <paramref name="today"/> with nothing logged.</summary>
    public static IReadOnlyList<DateOnly> MissingDays(
        int year, int month, DateOnly today, DateOnly countFrom, WorkSchedule schedule,
        IReadOnlySet<DateOnly> logged, IReadOnlySet<DateOnly> daysOff
    ) {
        var first = new DateOnly(year, month, 1);
        var last = first.AddMonths(1).AddDays(-1);
        var from = first > countFrom ? first : countFrom;
        var to = last < today ? last : today.AddDays(-1);
        return schedule.WorkingDaysBetween(from, to, daysOff).Select(d => d.Date).Where(d => !logged.Contains(d)).ToList();
    }
}
