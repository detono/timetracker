using MediatR;
using TimeTracker.Application.Common.Models;

namespace TimeTracker.Application.Clients.Commands.ToggleClientStatus;

/// <summary>
/// Deactivating a client only stops it from being picked for projects; projects that
/// already point to it keep it.
/// </summary>
public record ToggleClientStatusCommand(Guid Id, bool IsActive) : IRequest<Result>;
