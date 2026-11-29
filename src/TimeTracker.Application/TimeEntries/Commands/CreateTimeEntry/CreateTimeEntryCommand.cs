using MediatR;
using TimeTracker.Application.Common.Models;
using TimeTracker.Application.TimeEntries.Dtos;

namespace TimeTracker.Application.TimeEntries.Commands.CreateTimeEntry;

/// <summary>
/// Logs a new block of time. If <see cref="TargetUserId"/> is null the entry is logged for
/// the calling user; an Employer may supply a different UserId to log on behalf of someone
/// else (e.g. correcting a missed entry).
/// </summary>
public record CreateTimeEntryCommand(
    Guid? TargetUserId,
    Guid HourTypeId,
    Guid? ProjectId,
    DateOnly WorkDate,
    TimeOnly StartTime,
    TimeOnly EndTime,
    int BreakMinutes,
    string? Notes,
    string? Location = null,
    double? Latitude = null,
    double? Longitude = null,
    Guid? ActivityId = null) : IRequest<Result<TimeEntryDto>>;
