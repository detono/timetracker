using TimeTracker.Application.Reports.Queries.GetGroupedHours;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Reports;

/// <summary>
/// The hours worked in a date range, for the hours per project, client and activity. Leave is
/// left out: a day off isn't time spent on a client or an activity, and counting it would make
/// "no project" the biggest share for anyone who took a holiday.
/// </summary>
public sealed class WorkedHours {
    private readonly IReadOnlyDictionary<Guid, Project> _projects;

    private WorkedHours(IReadOnlyList<TimeEntry> entries, IReadOnlyDictionary<Guid, Project> projects) {
        Entries = entries;
        _projects = projects;
    }

    public IReadOnlyList<TimeEntry> Entries { get; }

    public static async Task<WorkedHours> LoadAsync(
        IUnitOfWork unitOfWork, IReadOnlyCollection<Guid> userIds, DateOnly from, DateOnly to, CancellationToken cancellationToken
    ) {
        if (userIds.Count == 0) {
            return new WorkedHours(Array.Empty<TimeEntry>(), new Dictionary<Guid, Project>());
        }

        var leaveTypes = (await unitOfWork.HourTypes.GetAllAsync(includeInactive: true, cancellationToken))
            .Where(t => t.IsLeave)
            .Select(t => t.Id)
            .ToHashSet();
        var entries = (await unitOfWork.TimeEntries.GetForUsersAsync(userIds, from, to, cancellationToken))
            .Where(e => !leaveTypes.Contains(e.HourTypeId))
            .ToList();
        var projects = (await unitOfWork.Projects.GetAllAsync(includeInactive: true, cancellationToken))
            .ToDictionary(p => p.Id);
        return new WorkedHours(entries, projects);
    }

    public Project? ProjectOf(TimeEntry entry) => entry.ProjectId is { } id ? _projects.GetValueOrDefault(id) : null;

    /// <summary>The client (through the entry's project) or the activity the entry counts for; null for none.</summary>
    public Guid? KeyOf(TimeEntry entry, HoursGrouping by) =>
        by == HoursGrouping.Client ? ProjectOf(entry)?.ClientId : entry.ActivityId;

    /// <summary>The names of every client or activity, archived ones included, by id.</summary>
    public static async Task<IReadOnlyDictionary<Guid, string>> NamesAsync(
        IUnitOfWork unitOfWork, HoursGrouping by, CancellationToken cancellationToken
    ) =>
        by == HoursGrouping.Client
            ? (await unitOfWork.Clients.GetAllAsync(includeInactive: true, cancellationToken)).ToDictionary(c => c.Id, c => c.Name)
            : (await unitOfWork.Activities.GetAllAsync(includeInactive: true, cancellationToken)).ToDictionary(a => a.Id, a => a.Name);
}
