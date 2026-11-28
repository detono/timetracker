using MediatR;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Reports.Queries.GetHoursBreakdown;

public class GetHoursBreakdownQueryHandler(
    IUnitOfWork unitOfWork,
    ICurrentUserService currentUser
) : IRequestHandler<GetHoursBreakdownQuery, Result<IReadOnlyList<HoursBreakdownCellDto>>> {
    public async Task<Result<IReadOnlyList<HoursBreakdownCellDto>>> Handle(
        GetHoursBreakdownQuery request, CancellationToken cancellationToken
    ) {
        if (request.To < request.From) {
            return Result<IReadOnlyList<HoursBreakdownCellDto>>.Failure("'To' date must not be before 'From' date.");
        }

        var scope = await ReportScope.ResolveAsync(unitOfWork, currentUser, request.UserId, cancellationToken);
        if (!scope.Succeeded) {
            return Result<IReadOnlyList<HoursBreakdownCellDto>>.Failure(scope.Error!, scope.ErrorType);
        }

        var people = scope.Value!.ToDictionary(u => u.Id, u => $"{u.FirstName} {u.LastName}");
        var worked = await WorkedHours.LoadAsync(unitOfWork, people.Keys.ToList(), request.From, request.To, cancellationToken);
        var names = await WorkedHours.NamesAsync(unitOfWork, request.By, cancellationToken);

        (string Key, string Label) ColumnOf(Domain.Entities.TimeEntry entry) {
            if (request.Across == HoursAcross.Person) {
                return (entry.UserId.ToString(), people.GetValueOrDefault(entry.UserId) ?? "Unknown");
            }

            var (start, _, label) = ReportPeriods.Bounds(ReportPeriods.Key(entry.WorkDate, request.Grouping), request.Grouping);
            return (start.ToString("yyyy-MM-dd"), label);
        }

        IReadOnlyList<HoursBreakdownCellDto> cells = worked.Entries
            .GroupBy(e => (Column: ColumnOf(e), Id: worked.KeyOf(e, request.By)))
            .Select(g => new HoursBreakdownCellDto(
                g.Key.Id,
                g.Key.Id is { } id ? names.GetValueOrDefault(id) : null,
                g.Key.Column.Key,
                g.Key.Column.Label,
                Math.Round(g.Sum(e => e.Duration.TotalHours), 2)))
            // Periods in order, people by name; within one, by name with the hours without one last.
            .OrderBy(c => request.Across == HoursAcross.Person ? c.ColumnLabel : c.ColumnKey, StringComparer.OrdinalIgnoreCase)
            .ThenBy(c => c.ColumnKey)
            .ThenBy(c => c.Id is null)
            .ThenBy(c => c.Name ?? "", StringComparer.OrdinalIgnoreCase)
            .ToList();

        return Result<IReadOnlyList<HoursBreakdownCellDto>>.Success(cells);
    }
}
