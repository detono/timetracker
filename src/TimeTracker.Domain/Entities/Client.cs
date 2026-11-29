using TimeTracker.Domain.Exceptions;

namespace TimeTracker.Domain.Entities;

/// <summary>
/// Who a <see cref="Project"/> is done for. Kept as its own record, so two projects for the
/// same client share one name instead of each spelling it their own way. Clients are never
/// hard-deleted once projects point to them; retiring one is a <see cref="Deactivate"/>.
/// </summary>
public class Client : TenantOwnedEntity {
    public const int MaxNameLength = 100;

    public string Name { get; private set; }

    /// <summary>This client's code in another system, like accounting; see <see cref="ExternalIds"/>.</summary>
    public string? ExternalId { get; private set; }

    public bool IsActive { get; private set; }

    private Client() {
        // EF Core
        Name = null!;
    }

    private Client(string name, string? externalId) {
        Name = NormalizeName(name);
        ExternalId = ExternalIds.Normalize(externalId);
        IsActive = true;
    }

    public static Client Create(string name, string? externalId = null) => new(name, externalId);

    public void Update(string name, string? externalId) {
        Name = NormalizeName(name);
        ExternalId = ExternalIds.Normalize(externalId);
        MarkUpdated();
    }

    public void Activate() {
        IsActive = true;
        MarkUpdated();
    }

    public void Deactivate() {
        IsActive = false;
        MarkUpdated();
    }

    private static string NormalizeName(string name) {
        var trimmed = name?.Trim();
        if (string.IsNullOrEmpty(trimmed)) {
            throw new DomainException("A client must have a name.");
        }

        if (trimmed.Length > MaxNameLength) {
            throw new DomainException($"A client's name can be at most {MaxNameLength} characters.");
        }

        return trimmed;
    }
}
