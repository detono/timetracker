using TimeTracker.Domain.Entities;

namespace TimeTracker.Domain.Interfaces;

public interface IClientRepository {
    Task<Client?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<List<Client>> GetAllAsync(bool includeInactive = false, CancellationToken cancellationToken = default);

    /// <summary>The client with this name, ignoring case and surrounding spaces, if there is one.</summary>
    Task<Client?> FindByNameAsync(string name, CancellationToken cancellationToken = default);

    /// <summary>Whether another client already has this name, ignoring case and surrounding spaces.</summary>
    Task<bool> NameExistsAsync(string name, Guid? excludingId = null, CancellationToken cancellationToken = default);

    Task AddAsync(Client client, CancellationToken cancellationToken = default);
    void Update(Client client);
}
