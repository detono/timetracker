using MediatR;
using TimeTracker.Application.Common.Models;

namespace TimeTracker.Application.Reports.Queries.GetGroupedHours;

/// <summary>What hours are added up by, next to per project (see GetProjectHoursQuery).</summary>
public enum HoursGrouping {
    Client,
    Activity
}

/// <summary>
/// Hours worked per client or per activity in the date range, for the people the caller may
/// see; leave isn't counted (see <see cref="WorkedHours"/>). Hours without one (no project, an internal project, or no activity) get their own last line,
/// so every grouping adds up to the same total.
/// </summary>
public record GetGroupedHoursQuery(DateOnly From, DateOnly To, HoursGrouping By, Guid? UserId = null)
    : IRequest<Result<IReadOnlyList<GroupedHoursLineDto>>>;

/// <param name="Id">The client's or activity's id; null for the hours without one.</param>
/// <param name="ProjectCount">How many projects these hours were logged on.</param>
/// <param name="BillableHours">The part of the hours logged on billable projects.</param>
public record GroupedHoursLineDto(
    Guid? Id,
    string? Name,
    int ProjectCount,
    double BillableHours,
    double TotalHours,
    int EntryCount);
