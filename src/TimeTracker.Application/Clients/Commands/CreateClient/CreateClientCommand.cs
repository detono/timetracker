using MediatR;
using TimeTracker.Application.Common.Models;

namespace TimeTracker.Application.Clients.Commands.CreateClient;

/// <param name="ExternalId">The client's code in another system, like accounting.</param>
public record CreateClientCommand(string Name, string? ExternalId = null) : IRequest<Result<Guid>>;
