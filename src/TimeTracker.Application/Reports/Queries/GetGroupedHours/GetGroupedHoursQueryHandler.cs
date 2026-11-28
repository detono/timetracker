using MediatR;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Entities;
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
        if (userIds.Count == 0) {
            return Result<IReadOnlyList<GroupedHoursLineDto>>.Success(Array.Empty<GroupedHoursLineDto>());
        }

        var entries = await unitOfWork.TimeEntries.GetForUsersAsync(userIds, request.From, request.To, cancellationToken);
        var projects = (await unitOfWork.Projects.GetAllAsync(includeInactive: true, cancellationToken))
            .ToDictionary(p => p.Id);
        var names = request.By == HoursGrouping.Client
            ? (await unitOfWork.Clients.GetAllAsync(includeInactive: true, cancellationToken)).ToDictionary(c => c.Id, c => c.Name)
            : (await unitOfWork.Activities.GetAllAsync(includeInactive: true, cancellationToken)).ToDictionary(a => a.Id, a => a.Name);

        Project? ProjectOf(TimeEntry e) => e.ProjectId is { } id ? projects.GetValueOrDefault(id) : null;
        Guid? KeyOf(TimeEntry e) => request.By == HoursGrouping.Client ? ProjectOf(e)?.ClientId : e.ActivityId;

        IReadOnlyList<GroupedHoursLineDto> lines = entries
            .GroupBy(KeyOf)
            .Select(g => new GroupedHoursLineDto(
                g.Key,
                g.Key is { } id ? names.GetValueOrDefault(id) : null,
                g.Where(e => e.ProjectId.HasValue).Select(e => e.ProjectId).Distinct().Count(),
                Math.Round(g.Where(e => ProjectOf(e)?.IsBillable == true).Sum(e => e.Duration.TotalHours), 2),
                Math.Round(g.Sum(e => e.Duration.TotalHours), 2),
                g.Count()))
            // By name; the hours without a client or activity last.
            .OrderBy(l => l.Id is null)
            .ThenBy(l => l.Name ?? "", StringComparer.OrdinalIgnoreCase)
            .ToList();

        return Result<IReadOnlyList<GroupedHoursLineDto>>.Success(lines);
    }
}
