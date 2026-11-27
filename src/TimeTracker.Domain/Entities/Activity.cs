using TimeTracker.Domain.Exceptions;

namespace TimeTracker.Domain.Entities;

/// <summary>
/// What kind of work a <see cref="TimeEntry"/> was, such as "Sales", "Support" or, for an
/// architect, "Permit". It sits next to the <see cref="HourType"/>: that one says whether
/// the hours are work or leave, this one says what the work was. Optional on every entry,
/// and never hard-deleted once used; retiring one is a <see cref="Deactivate"/>.
/// </summary>
public class Activity : TenantOwnedEntity {
    public const int MaxNameLength = 100;

    public string Name { get; private set; }
    public bool IsActive { get; private set; }

    private Activity() {
        // EF Core
        Name = null!;
    }

    private Activity(string name) {
        Name = NormalizeName(name);
        IsActive = true;
    }

    public static Activity Create(string name) => new(name);

    public void Rename(string name) {
        Name = NormalizeName(name);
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
            throw new DomainException("An activity must have a name.");
        }

        if (trimmed.Length > MaxNameLength) {
            throw new DomainException($"An activity's name can be at most {MaxNameLength} characters.");
        }

        return trimmed;
    }
}
