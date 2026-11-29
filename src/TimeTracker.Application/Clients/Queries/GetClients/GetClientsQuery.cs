using MediatR;
using TimeTracker.Application.Clients.Dtos;
using TimeTracker.Application.Common.Models;

namespace TimeTracker.Application.Clients.Queries.GetClients;

public record GetClientsQuery(bool IncludeInactive = false) : IRequest<Result<IReadOnlyList<ClientDto>>>;
