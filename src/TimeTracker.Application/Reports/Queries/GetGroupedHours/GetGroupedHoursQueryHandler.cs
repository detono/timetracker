using MediatR;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Reports.Queries.GetGroupedHours;

public class GetGroupedHoursQueryHandler(
    IUnitOfWork unitOfWork,
    ICurrentUserService currentUser
) : IRequestHandler<GetGroupedHoursQuery, Result<IReadOnlyList<GroupedHoursLineDto>>> {
    public async Task<Result<IReadOnlyList<GroupedHoursLineDto>>> Handle(
        GetGroupedHoursQuery request, CancellationToken cancellationToken
    ) {
        if (request.To < request.From) {
            return Result<IReadOnlyList<GroupedHoursLineDto>>.Failure("'To' date must not be before 'From' date.");
        }

        var scope = await ReportScope.ResolveAsync(unitOfWork, currentUser, request.UserId, cancellationToken);
        if (!scope.Succeeded) {
            return Result<IReadOnlyList<GroupedHoursLineDto>>.Failure(scope.Error!, scope.ErrorType);
        }

        var userIds = scope.Value!.Select(u => u.Id).ToList();
        var worked = await WorkedHours.LoadAsync(unitOfWork, userIds, request.From, request.To, cancellationToken);
        var names = await WorkedHours.NamesAsync(unitOfWork, request.By, cancellationToken);

        IReadOnlyList<GroupedHoursLineDto> lines = worked.Entries
            .GroupBy(e => worked.KeyOf(e, request.By))
            .Select(g => new GroupedHoursLineDto(
                g.Key,
                g.Key is { } id ? names.GetValueOrDefault(id) : null,
                g.Where(e => e.ProjectId.HasValue).Select(e => e.ProjectId).Distinct().Count(),
                Math.Round(g.Where(e => worked.ProjectOf(e)?.IsBillable == true).Sum(e => e.Duration.TotalHours), 2),
                Math.Round(g.Sum(e => e.Duration.TotalHours), 2),
                g.Count()))
            // By name; the hours without a client or activity last.
            .OrderBy(l => l.Id is null)
            .ThenBy(l => l.Name ?? "", StringComparer.OrdinalIgnoreCase)
            .ToList();

        return Result<IReadOnlyList<GroupedHoursLineDto>>.Success(lines);
    }
}
