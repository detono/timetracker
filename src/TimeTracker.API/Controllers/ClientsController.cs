using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TimeTracker.API.Authorization;
using TimeTracker.Application.Clients.Commands.CreateClient;
using TimeTracker.Application.Clients.Commands.ToggleClientStatus;
using TimeTracker.Application.Clients.Commands.UpdateClient;
using TimeTracker.Application.Clients.Dtos;
using TimeTracker.Application.Clients.Queries.GetClients;

namespace TimeTracker.API.Controllers;

/// <summary>Who projects are done for. Employer only; others see the client's name on each project.</summary>
[Authorize(Policy = AuthorizationPolicies.TenantMember, Roles = "Employer")]
public class ClientsController : ApiControllerBase {
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ClientDto>>> Get(
        [FromQuery] bool includeInactive = false, CancellationToken cancellationToken = default
    ) {
        return HandleResult(await Mediator.Send(new GetClientsQuery(includeInactive), cancellationToken));
    }

    [HttpPost]
    public async Task<ActionResult<Guid>> Create(CreateClientCommand command, CancellationToken cancellationToken) {
        return HandleResult(await Mediator.Send(command, cancellationToken));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult> Update(Guid id, UpdateClientCommand command, CancellationToken cancellationToken) {
        if (id != command.Id) {
            return BadRequest("The ID in the URL must match the ID in the request body.");
        }

        return HandleResult(await Mediator.Send(command, cancellationToken));
    }

    [HttpPatch("{id:guid}/status")]
    public async Task<ActionResult> ToggleStatus(Guid id, [FromBody] bool isActive, CancellationToken cancellationToken) {
        return HandleResult(await Mediator.Send(new ToggleClientStatusCommand(id, isActive), cancellationToken));
    }
}
