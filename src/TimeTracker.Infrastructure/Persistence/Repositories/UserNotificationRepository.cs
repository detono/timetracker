using Microsoft.EntityFrameworkCore;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Infrastructure.Persistence.Repositories;

public class UserNotificationRepository(ApplicationDbContext context) : IUserNotificationRepository {
    public async Task<IReadOnlyList<UserNotification>> GetForUserAsync(
        Guid userId, DateTime sinceUtc, int limit, CancellationToken cancellationToken = default
    ) =>
        await context.UserNotifications.AsNoTracking()
            .Where(n => n.UserId == userId && n.CreatedAtUtc >= sinceUtc)
            .OrderByDescending(n => n.CreatedAtUtc)
            .Take(limit)
            .ToListAsync(cancellationToken);

    public async Task AddAsync(UserNotification notification, CancellationToken cancellationToken = default) =>
        await context.UserNotifications.AddAsync(notification, cancellationToken);

    public async Task RemoveOlderThanAsync(Guid userId, DateTime beforeUtc, CancellationToken cancellationToken = default) {
        var old = await context.UserNotifications
            .Where(n => n.UserId == userId && n.CreatedAtUtc < beforeUtc)
            .ToListAsync(cancellationToken);
        context.UserNotifications.RemoveRange(old);
    }
}
