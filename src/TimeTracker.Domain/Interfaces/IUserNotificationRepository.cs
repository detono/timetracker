using TimeTracker.Domain.Entities;

namespace TimeTracker.Domain.Interfaces;

public interface IUserNotificationRepository {
    /// <summary>The user's notifications since <paramref name="sinceUtc"/>, newest first.</summary>
    Task<IReadOnlyList<UserNotification>> GetForUserAsync(
        Guid userId, DateTime sinceUtc, int limit, CancellationToken cancellationToken = default);

    Task AddAsync(UserNotification notification, CancellationToken cancellationToken = default);

    Task RemoveOlderThanAsync(Guid userId, DateTime beforeUtc, CancellationToken cancellationToken = default);
}
