using MediatR;
using TimeTracker.Application.Common.Models;
using TimeTracker.Application.TimeEntries.Dtos;

namespace TimeTracker.Application.TimeEntries.Commands.UpdateTimeEntry;

/// <param name="ActivityId">
/// What kind of work it was. Left out or null removes it, the same as for the project.
/// </param>
public record UpdateTimeEntryCommand(
    Guid Id,
    Guid HourTypeId,
    DateOnly WorkDate,
    TimeOnly StartTime,
    TimeOnly EndTime,
    int BreakMinutes,
    string? Notes,
    Guid? ProjectId,
    string? Location = null,
    double? Latitude = null,
    double? Longitude = null,
    Guid? ActivityId = null
) : IRequest<Result<TimeEntryDto>>;
