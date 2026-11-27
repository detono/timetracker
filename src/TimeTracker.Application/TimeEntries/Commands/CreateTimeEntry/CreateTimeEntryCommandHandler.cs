using MediatR;
using TimeTracker.Application.AuditLog;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Application.LockedMonths;
using TimeTracker.Application.TimeEntries.Dtos;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.TimeEntries.Commands.CreateTimeEntry;

public class CreateTimeEntryCommandHandler(
    IUnitOfWork unitOfWork,
    MonthLocks monthLocks,
    ICurrentUserService currentUser,
    AuditTrail audit
) : IRequestHandler<CreateTimeEntryCommand, Result<TimeEntryDto>> {
    public async Task<Result<TimeEntryDto>>
        Handle(CreateTimeEntryCommand request, CancellationToken cancellationToken) {
        var targetUserId = request.TargetUserId ?? currentUser.UserId;

        // Only an Employer may log time on behalf of somebody else.
        if (targetUserId != currentUser.UserId && currentUser.Role != UserRole.Employer) {
            return Result<TimeEntryDto>.Failure(
                "You are not allowed to log time on behalf of another employee.",
                ResultErrorType.Forbidden);
        }

        if (await monthLocks.FindLockedAsync(request.WorkDate, cancellationToken) is { } locked) {
            return Result<TimeEntryDto>.Failure(locked, ResultErrorType.Conflict);
        }

        var targetUser = await unitOfWork.Users.GetByIdAsync(targetUserId, cancellationToken);
        if (targetUser is null) {
            return Result<TimeEntryDto>.Failure("Target user was not found.", ResultErrorType.NotFound);
        }

        var hourType = await unitOfWork.HourTypes.GetByIdAsync(request.HourTypeId, cancellationToken);
        if (hourType is null || !hourType.IsActive) {
            return Result<TimeEntryDto>.Failure(
                "Hour type was not found or is no longer active.",
                ResultErrorType.Validation
            );
        }

        string? projectName = null;
        if (request.ProjectId.HasValue) { 
            var project = await unitOfWork.Projects.GetByIdAsync(request.ProjectId.Value, cancellationToken);
            if (project is null) {
                return Result<TimeEntryDto>.Failure("Project was not found.", ResultErrorType.Validation);
            }

            if (!project.IsOpenTo(targetUserId)) {
                return Result<TimeEntryDto>.Failure(
                    $"Only the people chosen for the project '{project.Name}' can log hours on it.",
                    ResultErrorType.Validation);
            }

            projectName = project.Name;
        }

        var activity = await EntryActivities.ResolveAsync(unitOfWork, request.ActivityId, null, cancellationToken);
        if (!activity.Succeeded) {
            return Result<TimeEntryDto>.Failure(activity.Error!, activity.ErrorType);
        }


        var entry = TimeEntry.Create(
            userId: targetUserId,
            hourTypeId: request.HourTypeId,
            workDate: request.WorkDate,
            startTime: request.StartTime,
            endTime: request.EndTime,
            breakMinutes: request.BreakMinutes,
            notes: request.Notes,
            projectId: request.ProjectId,
            location: request.Location,
            latitude: request.Latitude,
            longitude: request.Longitude,
            activityId: activity.Value?.Id
        );

        await unitOfWork.TimeEntries.AddAsync(entry, cancellationToken);
        if (!audit.IsDoneBy(targetUserId)) {
            await audit.RecordAsync(AuditAction.TimeEntryCreated, targetUser,
                new Dictionary<string, string> { ["entry"] = AuditTrail.Describe(entry, hourType) }, cancellationToken);
        }

        await unitOfWork.SaveChangesAsync(cancellationToken);

        var dto = new TimeEntryDto(
            entry.Id,
            entry.UserId,
            $"{targetUser.FirstName} {targetUser.LastName}",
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