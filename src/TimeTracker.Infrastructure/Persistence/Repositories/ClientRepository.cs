using Microsoft.EntityFrameworkCore;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Infrastructure.Persistence.Repositories;

public class ClientRepository(ApplicationDbContext context) : IClientRepository {
    public Task<Client?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default) =>
        context.Clients.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);

    public async Task<List<Client>> GetAllAsync(bool includeInactive = false, CancellationToken cancellationToken = default) {
        var query = context.Clients.AsQueryable();

        if (!includeInactive) {
            query = query.Where(c => c.IsActive);
        }

        return await query.OrderBy(c => c.Name).ToListAsync(cancellationToken);
    }

    public Task<Client?> FindByNameAsync(string name, CancellationToken cancellationToken = default) {
        // Names are stored trimmed, so only the case needs ignoring here.
        var normalized = name.Trim().ToLower();
        return context.Clients
            .Where(c => c.Name.ToLower() == normalized)
            .OrderBy(c => c.CreatedAtUtc)
            .FirstOrDefaultAsync(cancellationToken);
    }

    public Task<bool> NameExistsAsync(string name, Guid? excludingId = null, CancellationToken cancellationToken = default) {
        var normalized = name.Trim().ToLower();
        return context.Clients.AnyAsync(c => c.Name.ToLower() == normalized && c.Id != excludingId, cancellationToken);
    }

    public async Task AddAsync(Client client, CancellationToken cancellationToken = default) =>
        await context.Clients.AddAsync(client, cancellationToken);

    public void Update(Client client) => context.Clients.Update(client);
}
