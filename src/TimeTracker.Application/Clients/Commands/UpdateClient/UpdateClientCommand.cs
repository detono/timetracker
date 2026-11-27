using MediatR;
using TimeTracker.Application.Common.Models;

namespace TimeTracker.Application.Clients.Commands.UpdateClient;

public record UpdateClientCommand(Guid Id, string Name, string? ExternalId = null) : IRequest<Result>;
