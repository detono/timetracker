using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TimeTracker.API.Authorization;
using TimeTracker.Application.Activities.Commands.CreateActivity;
using TimeTracker.Application.Activities.Commands.RenameActivity;
using TimeTracker.Application.Activities.Commands.ToggleActivityStatus;
using TimeTracker.Application.Activities.Dtos;
using TimeTracker.Application.Activities.Queries.GetActivities;

namespace TimeTracker.API.Controllers;

/// <summary>What kind of work an entry was. Everyone can list them; only employers manage them.</summary>
[Authorize(Policy = AuthorizationPolicies.TenantMember)]
public class ActivitiesController : ApiControllerBase {
    /// <summary>The active activities; with includeInactive=true, employers also get the archived ones.</summary>
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ActivityDto>>> Get(
        [FromQuery] bool includeInactive = false, CancellationToken cancellationToken = default
    ) {
        return HandleResult(await Mediator.Send(new GetActivitiesQuery(includeInactive), cancellationToken));
    }

    [HttpPost]
    [Authorize(Roles = "Employer")]
    public async Task<ActionResult<Guid>> Create(CreateActivityCommand command, CancellationToken cancellationToken) {
        return HandleResult(await Mediator.Send(command, cancellationToken));
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = "Employer")]
    public async Task<ActionResult> Rename(Guid id, RenameActivityCommand command, CancellationToken cancellationToken) {
        if (id != command.Id) {
            return BadRequest("The ID in the URL must match the ID in the request body.");
        }

        return HandleResult(await Mediator.Send(command, cancellationToken));
    }

    [HttpPatch("{id:guid}/status")]
    [Authorize(Roles = "Employer")]
    public async Task<ActionResult> ToggleStatus(Guid id, [FromBody] bool isActive, CancellationToken cancellationToken) {
        return HandleResult(await Mediator.Send(new ToggleActivityStatusCommand(id, isActive), cancellationToken));
    }
}
