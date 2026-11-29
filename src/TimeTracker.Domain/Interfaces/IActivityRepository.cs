using TimeTracker.Domain.Entities;

namespace TimeTracker.Domain.Interfaces;

public interface IActivityRepository {
    Task<Activity?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<List<Activity>> GetAllAsync(bool includeInactive = false, CancellationToken cancellationToken = default);

    /// <summary>Whether another activity already has this name, ignoring case and surrounding spaces.</summary>
    Task<bool> NameExistsAsync(string name, Guid? excludingId = null, CancellationToken cancellationToken = default);

    Task AddAsync(Activity activity, CancellationToken cancellationToken = default);
    void Update(Activity activity);
}
