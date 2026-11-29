using MediatR;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Application.Leave;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Notifications;

/// <param name="Kind">LeaveRequested, LeaveApproved, LeaveRejected or LeaveCancelled.</param>
/// <param name="PersonName">Who asked for the leave.</param>
public record NotificationDto(
    Guid Id, string Kind, DateTime CreatedAtUtc, Guid LeaveRequestId, string PersonName, DateOnly StartDate, DateOnly EndDate);

/// <summary>What other people did lately that concerns the caller, newest first, as far as it still holds.</summary>
public record GetNotificationsQuery : IRequest<Result<IReadOnlyList<NotificationDto>>>;

public class GetNotificationsQueryHandler(
    IUnitOfWork unitOfWork, ICurrentUserService currentUser, IDateTimeProvider clock, LeaveService leave
) : IRequestHandler<GetNotificationsQuery, Result<IReadOnlyList<NotificationDto>>> {
    private const int Limit = 50;

    public async Task<Result<IReadOnlyList<NotificationDto>>> Handle(
        GetNotificationsQuery request, CancellationToken cancellationToken
    ) {
        var notifications = await unitOfWork.Notifications.GetForUserAsync(
            currentUser.UserId, clock.UtcNow - UserNotification.KeptFor, Limit, cancellationToken);
        if (notifications.Count == 0) {
            return Result<IReadOnlyList<NotificationDto>>.Success(Array.Empty<NotificationDto>());
        }

        var requests = (await unitOfWork.LeaveRequests.GetByIdsAsync(
            notifications.Select(n => n.LeaveRequestId).Distinct().ToList(), cancellationToken)).ToDictionary(r => r.Id);
        var people = new Dictionary<Guid, User>();
        foreach (var userId in requests.Values.Select(r => r.UserId).Distinct()) {
            if (await unitOfWork.Users.GetByIdAsync(userId, cancellationToken) is { } user) {
                people[userId] = user;
            }
        }

        var dtos = new List<NotificationDto>();
        foreach (var n in notifications) {
            if (!requests.TryGetValue(n.LeaveRequestId, out var leaveRequest)
                || !people.TryGetValue(leaveRequest.UserId, out var person)
                || KindOf(leaveRequest.Status) != n.Kind
                // Someone else's leave is only for who may still decide on it.
                || (person.Id != currentUser.UserId && !leave.CanReview(person))) {
                continue;
            }

            dtos.Add(new NotificationDto(
                n.Id, n.Kind.ToString(), n.CreatedAtUtc, leaveRequest.Id, $"{person.FirstName} {person.LastName}",
                leaveRequest.StartDate, leaveRequest.EndDate));
        }

        return Result<IReadOnlyList<NotificationDto>>.Success(dtos);
    }

    internal static NotificationKind KindOf(LeaveRequestStatus status) => status switch {
        LeaveRequestStatus.Pending => NotificationKind.LeaveRequested,
        LeaveRequestStatus.Approved => NotificationKind.LeaveApproved,
        LeaveRequestStatus.Rejected => NotificationKind.LeaveRejected,
        _ => NotificationKind.LeaveCancelled
    };
}

/// <summary>
/// Adds to the feed. Call it before the handler's SaveChanges, so news is saved together with
/// the change: never about something that didn't happen.
/// </summary>
public class NotificationFeed(IUnitOfWork unitOfWork, IDateTimeProvider clock, LeaveNotifications leaveNotifications) {
    /// <summary>A new request is news for whoever decides on it; a decision for the requester, unless it's their own doing.</summary>
    public async Task LeaveChangedAsync(
        LeaveRequest request, User requester, Guid actorId, CancellationToken cancellationToken
    ) {
        IEnumerable<Guid> recipients;
        if (request.Status == LeaveRequestStatus.Pending) {
            var (approvers, _) = await leaveNotifications.ApproversOfAsync(requester, cancellationToken);
            recipients = approvers.Select(u => u.Id);
        } else {
            recipients = [requester.Id];
        }

        var now = clock.UtcNow;
        foreach (var userId in recipients.Where(id => id != actorId).Distinct()) {
            await unitOfWork.Notifications.RemoveOlderThanAsync(userId, now - UserNotification.KeptFor, cancellationToken);
            await unitOfWork.Notifications.AddAsync(
                UserNotification.ForLeave(userId, GetNotificationsQueryHandler.KindOf(request.Status), request.Id, now),
                cancellationToken);
        }
    }
}
