using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using TimeTracker.API.Authorization;
using TimeTracker.Application.Notifications;

namespace TimeTracker.API.Controllers;

/// <summary>What other people did lately that concerns the caller. The mobile app checks it in the background.</summary>
[Authorize(Policy = AuthorizationPolicies.TenantMember)]
public class NotificationsController : ApiControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<NotificationDto>>> GetMine(CancellationToken cancellationToken)
    {
        var result = await Mediator.Send(new GetNotificationsQuery(), cancellationToken);
        return HandleResult(result);
    }
}
