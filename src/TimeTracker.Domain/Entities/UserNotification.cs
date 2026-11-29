using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Exceptions;

namespace TimeTracker.Domain.Entities;

/// <summary>
/// Something another person did that concerns <see cref="UserId"/>. Saved together with the
/// change it's about; the mobile app looks for new ones now and then. It only points at the
/// leave request: what it says is read from the request itself, so it's never out of date.
/// </summary>
public class UserNotification : TenantOwnedEntity {
    /// <summary>How long it stays in the feed. A phone that was off longer opens the app anyway.</summary>
    public static readonly TimeSpan KeptFor = TimeSpan.FromDays(7);

    public Guid UserId { get; private set; }
    public NotificationKind Kind { get; private set; }
    public Guid LeaveRequestId { get; private set; }

    private UserNotification() {
        // EF Core
    }

    public static UserNotification ForLeave(Guid userId, NotificationKind kind, Guid leaveRequestId, DateTime nowUtc) {
        if (userId == Guid.Empty || leaveRequestId == Guid.Empty) {
            throw new DomainException("A notification needs a recipient and a leave request.");
        }

        return new UserNotification {
            UserId = userId, Kind = kind, LeaveRequestId = leaveRequestId, CreatedAtUtc = nowUtc
        };
    }
}
