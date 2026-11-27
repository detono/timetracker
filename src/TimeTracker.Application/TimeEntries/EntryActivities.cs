using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.TimeEntries;

/// <summary>Checks the activity an entry is logged on, shared by creating and changing entries.</summary>
public static class EntryActivities {
    /// <summary>
    /// The activity, or null when none is picked. An archived activity can only stay on an
    /// entry that already has it, so old entries can still be corrected.
    /// </summary>
    public static async Task<Result<Activity?>> ResolveAsync(
        IUnitOfWork unitOfWork, Guid? activityId, Guid? currentActivityId, CancellationToken cancellationToken
    ) {
        if (activityId is null) {
            return Result<Activity?>.Success(null);
        }

        var activity = await unitOfWork.Activities.GetByIdAsync(activityId.Value, cancellationToken);
        if (activity is null || (!activity.IsActive && activity.Id != currentActivityId)) {
            return Result<Activity?>.Failure("Activity was not found or is no longer active.", ResultErrorType.Validation);
        }

        return Result<Activity?>.Success(activity);
    }

    /// <summary>Every activity's name by id, archived ones too, for showing logged entries.</summary>
    public static async Task<Dictionary<Guid, string>> NamesAsync(IUnitOfWork unitOfWork, CancellationToken cancellationToken) =>
        (await unitOfWork.Activities.GetAllAsync(includeInactive: true, cancellationToken)).ToDictionary(a => a.Id, a => a.Name);
}
