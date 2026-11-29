using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Projects;

/// <summary>Checks shared by creating and changing a project.</summary>
public static class ProjectRules {
    /// <summary>
    /// The id of the project's client: the one picked by id, or else the one with this name,
    /// which is added when there's none yet. Null when neither is given. An archived client
    /// can only stay on the project that already has it, not be picked anew.
    /// </summary>
    public static async Task<Result<Guid?>> ResolveClientAsync(
        IUnitOfWork unitOfWork, Guid? clientId, string? clientName, Guid? currentClientId,
        CancellationToken cancellationToken
    ) {
        if (clientId.HasValue) {
            var client = await unitOfWork.Clients.GetByIdAsync(clientId.Value, cancellationToken);
            if (client is null || (!client.IsActive && client.Id != currentClientId)) {
                return Result<Guid?>.Failure("The client was not found.", ResultErrorType.Validation);
            }

            return Result<Guid?>.Success(client.Id);
        }

        if (string.IsNullOrWhiteSpace(clientName)) {
            return Result<Guid?>.Success(null);
        }

        var existing = await unitOfWork.Clients.FindByNameAsync(clientName, cancellationToken);
        if (existing is not null) {
            return Result<Guid?>.Success(existing.Id);
        }

        var created = Client.Create(clientName);
        await unitOfWork.Clients.AddAsync(created, cancellationToken);
        return Result<Guid?>.Success(created.Id);
    }

    /// <summary>The members as ids, after checking they're all people in this company.</summary>
    public static async Task<Result<IReadOnlyList<Guid>>> ResolveMembersAsync(
        IUnitOfWork unitOfWork, IReadOnlyList<Guid>? memberIds, CancellationToken cancellationToken
    ) {
        var ids = (memberIds ?? Array.Empty<Guid>()).Distinct().ToList();
        if (ids.Count == 0) {
            return Result<IReadOnlyList<Guid>>.Success(ids);
        }

        // The users query only returns this company's people.
        var known = (await unitOfWork.Users.GetAllAsync(cancellationToken))
            .Where(u => u.Role != UserRole.PlatformAdmin)
            .Select(u => u.Id)
            .ToHashSet();

        return ids.All(known.Contains)
            ? Result<IReadOnlyList<Guid>>.Success(ids)
            : Result<IReadOnlyList<Guid>>.Failure("A project member was not found.", ResultErrorType.Validation);
    }
}
