using MediatR;
using TimeTracker.Application.Clients.Dtos;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Clients.Queries.GetClients;

/// <summary>Only employers see the client list; everyone else gets the client's name on each project.</summary>
public class GetClientsQueryHandler(
    IUnitOfWork unitOfWork,
    ICurrentUserService currentUserService
) : IRequestHandler<GetClientsQuery, Result<IReadOnlyList<ClientDto>>> {
    public async Task<Result<IReadOnlyList<ClientDto>>> Handle(GetClientsQuery request, CancellationToken cancellationToken) {
        if (currentUserService.Role != UserRole.Employer) {
            return Result<IReadOnlyList<ClientDto>>.Failure("Only employers can manage clients.", ResultErrorType.Forbidden);
        }

        var clients = await unitOfWork.Clients.GetAllAsync(request.IncludeInactive, cancellationToken);
        var projects = await unitOfWork.Projects.GetAllAsync(includeInactive: true, cancellationToken);
        var clientOfProject = projects
            .Where(p => p.ClientId.HasValue)
            .ToDictionary(p => p.Id, p => p.ClientId!.Value);

        var today = DateTime.UtcNow;
        var hoursThisMonth = (await unitOfWork.TimeEntries.GetAllWithProjectIdAsync(cancellationToken))
            .Where(e => e.WorkDate.Year == today.Year && e.WorkDate.Month == today.Month)
            .Where(e => clientOfProject.ContainsKey(e.ProjectId!.Value))
            .GroupBy(e => clientOfProject[e.ProjectId!.Value])
            .ToDictionary(g => g.Key, g => g.Sum(e => e.Duration.TotalHours));

        IReadOnlyList<ClientDto> dtos = clients
            .Select(c => new ClientDto(
                c.Id,
                c.Name,
                c.ExternalId,
                c.IsActive,
                projects.Count(p => p.ClientId == c.Id),
                Math.Round(hoursThisMonth.GetValueOrDefault(c.Id), 2)
            ))
            .ToList();

        return Result<IReadOnlyList<ClientDto>>.Success(dtos);
    }
}
