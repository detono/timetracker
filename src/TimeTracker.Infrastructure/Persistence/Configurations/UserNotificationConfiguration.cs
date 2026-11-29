using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using TimeTracker.Domain.Entities;

namespace TimeTracker.Infrastructure.Persistence.Configurations;

public class UserNotificationConfiguration : IEntityTypeConfiguration<UserNotification> {
    public void Configure(EntityTypeBuilder<UserNotification> builder) {
        builder.ToTable("UserNotifications");
        builder.HasKey(n => n.Id);
        builder.HasIndex(n => new { n.UserId, n.CreatedAtUtc });

        builder.HasOne<User>().WithMany().HasForeignKey(n => n.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<LeaveRequest>().WithMany().HasForeignKey(n => n.LeaveRequestId).OnDelete(DeleteBehavior.Cascade);
    }
}
