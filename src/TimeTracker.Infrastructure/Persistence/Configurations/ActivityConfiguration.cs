using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using TimeTracker.Domain.Entities;

namespace TimeTracker.Infrastructure.Persistence.Configurations;

public class ActivityConfiguration : IEntityTypeConfiguration<Activity> {
    public void Configure(EntityTypeBuilder<Activity> builder) {
        builder.Property(a => a.Name).HasMaxLength(Activity.MaxNameLength).IsRequired();

        // A name is unique per company, ignoring case. That index is on lower("Name"), which
        // EF can't describe, so the migration that adds this table creates it in SQL.
    }
}
