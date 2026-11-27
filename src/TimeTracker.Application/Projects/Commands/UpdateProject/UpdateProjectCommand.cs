using MediatR;
using TimeTracker.Application.Common.Models;

namespace TimeTracker.Application.Projects.Commands.UpdateProject;

/// <param name="ClientId">The client it's done for. Wins over <paramref name="ClientName"/>.</param>
/// <param name="ClientName">
/// Kept for older apps: the client with this name, created when there's none yet.
/// </param>
/// <param name="MemberIds">Who may log hours on it. Empty or left out means everyone.</param>
public record UpdateProjectCommand(
    Guid Id,
    string Name,
    string? ClientName,
    decimal? BudgetHours = null,
    bool IsBillable = false,
    IReadOnlyList<Guid>? MemberIds = null,
    Guid? ClientId = null
) : IRequest<Result>;
