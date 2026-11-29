using MediatR;
using TimeTracker.Application.AuditLog;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Application.LockedMonths;
using TimeTracker.Application.TimeEntries.Dtos;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.TimeEntries.Commands.UpdateTimeEntry;

public class UpdateTimeEntryCommandHandler(
    IUnitOfWork unitOfWork,
    MonthLocks monthLocks,
    ICurrentUserService currentUser,
    AuditTrail audit
) : IRequestHandler<UpdateTimeEntryCommand, Result<TimeEntryDto>> {
    public async Task<Result<TimeEntryDto>>
        Handle(UpdateTimeEntryCommand request, CancellationToken cancellationToken) {
        var entry = await unitOfWork.TimeEntries.GetByIdAsync(request.Id, cancellationToken);
        if (entry is null) {
            return Result<TimeEntryDto>.Failure("Time entry was not found.", ResultErrorType.NotFound);
        }

        if (entry.UserId != currentUser.UserId && currentUser.Role != UserRole.Employer) {
            return Result<TimeEntryDto>.Failure("You are not allowed to edit this time entry.",
                ResultErrorType.Forbidden);
        }

        // Neither moving an entry out of a locked month nor into one.
        if (await monthLocks.FindLockedAsync(entry.WorkDate, cancellationToken) is { } lockedFrom) {
            return Result<TimeEntryDto>.Failure(lockedFrom, ResultErrorType.Conflict);
        }

        if (await monthLocks.FindLockedAsync(request.WorkDate, cancellationToken) is { } lockedTo) {
            return Result<TimeEntryDto>.Failure(lockedTo, ResultErrorType.Conflict);
        }

        var hourType = await unitOfWork.HourTypes.GetByIdAsync(request.HourTypeId, cancellationToken);
        if (hourType is null || !hourType.IsActive) {
            return Result<TimeEntryDto>.Failure("Hour type was not found or is no longer active.",
                ResultErrorType.Validation);
        }

        string? projectName = null;
        if (request.ProjectId.HasValue) { 
            var project = await unitOfWork.Projects.GetByIdAsync(request.ProjectId.Value, cancellationToken);
            if (project is null) {
                return Result<TimeEntryDto>.Failure("Project was not found.", ResultErrorType.Validation);
            }

            // Only checked when the project changes, so someone taken off a project can still
            // correct the hours they logged on it earlier.
            if (request.ProjectId != entry.ProjectId && !project.IsOpenTo(entry.UserId)) {
                return Result<TimeEntryDto>.Failure(
                    $"Only the people chosen for the project '{project.Name}' can log hours on it.",
                    ResultErrorType.Validation);
            }

            projectName = project.Name;
        }

        var activity = await EntryActivities.ResolveAsync(unitOfWork, request.ActivityId, entry.ActivityId, cancellationToken);
        if (!activity.Succeeded) {
            return Result<TimeEntryDto>.Failure(activity.Error!, activity.ErrorType);
        }

        var before = audit.IsDoneBy(entry.UserId)
            ? null
            : AuditTrail.Describe(entry, await unitOfWork.HourTypes.GetByIdAsync(entry.HourTypeId, cancellationToken));

        entry.Reschedule(request.WorkDate);
        entry.SetTimes(request.StartTime, request.EndTime, request.BreakMinutes);
        entry.SetHourType(request.HourTypeId);
        entry.UpdateNotes(request.Notes);
        entry.UpdateProjectId(request.ProjectId);
        entry.SetActivity(activity.Value?.Id);
        entry.SetLocation(request.Location, request.Latitude, request.Longitude);
        
        unitOfWork.TimeEntries.Update(entry);
        var user = await unitOfWork.Users.GetByIdAsync(entry.UserId, cancellationToken);
        if (before is not null) {
            await audit.RecordAsync(AuditAction.TimeEntryUpdated, user, new Dictionary<string, string> {
                ["before"] = before,
                ["after"] = AuditTrail.Describe(entry, hourType)
            }, cancellationToken);
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);
        
        var dto = new TimeEntryDto(
            entry.Id,
            entry.UserId,
            user is null ? string.Empty : $"{user.FirstName} {user.LastName}",
            hourType.Id,
            hourType.LocalizedNames, 
            hourType.ColorHex,
            entry.WorkDate,
            entry.StartTime,
            entry.EndTime,
            entry.BreakMinutes,
            Math.Round(entry.Duration.TotalHours, 2),
            entry.Notes,
            entry.ProjectId,
            projectName,
            entry.Location,
            entry.Latitude,
            entry.Longitude,
            entry.ActivityId,
            activity.Value?.Name
        );


        return Result<TimeEntryDto>.Success(dto);
    }
}