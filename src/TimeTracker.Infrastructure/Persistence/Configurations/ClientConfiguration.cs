using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using TimeTracker.Domain.Entities;

namespace TimeTracker.Infrastructure.Persistence.Configurations;

public class ClientConfiguration : IEntityTypeConfiguration<Client> {
    public void Configure(EntityTypeBuilder<Client> builder) {
        builder.Property(c => c.Name).HasMaxLength(Client.MaxNameLength).IsRequired();
        builder.Property(c => c.ExternalId).HasMaxLength(ExternalIds.MaxLength);

        // A name is unique per company, ignoring case. That index is on lower("Name"), which
        // EF can't describe, so the migration that adds this table creates it in SQL.
    }
}
