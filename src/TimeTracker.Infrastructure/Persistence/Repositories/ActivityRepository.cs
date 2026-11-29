using Microsoft.EntityFrameworkCore;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Infrastructure.Persistence.Repositories;

public class ActivityRepository(ApplicationDbContext context) : IActivityRepository {
    public Task<Activity?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default) =>
        context.Activities.FirstOrDefaultAsync(a => a.Id == id, cancellationToken);

    public async Task<List<Activity>> GetAllAsync(bool includeInactive = false, CancellationToken cancellationToken = default) {
        var query = context.Activities.AsQueryable();

        if (!includeInactive) {
            query = query.Where(a => a.IsActive);
        }

        return await query.OrderBy(a => a.Name).ToListAsync(cancellationToken);
    }

    public Task<bool> NameExistsAsync(string name, Guid? excludingId = null, CancellationToken cancellationToken = default) {
        // Names are stored trimmed, so only the case needs ignoring here.
        var normalized = name.Trim().ToLower();
        return context.Activities.AnyAsync(a => a.Name.ToLower() == normalized && a.Id != excludingId, cancellationToken);
    }

    public async Task AddAsync(Activity activity, CancellationToken cancellationToken = default) =>
        await context.Activities.AddAsync(activity, cancellationToken);

    public void Update(Activity activity) => context.Activities.Update(activity);
}
