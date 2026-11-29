using MediatR;
using TimeTracker.Application.Common.Models;

namespace TimeTracker.Application.Activities.Commands.ToggleActivityStatus;

/// <summary>
/// Archiving an activity only stops it from being picked for new hours; entries already
/// logged on it keep it.
/// </summary>
public record ToggleActivityStatusCommand(Guid Id, bool IsActive) : IRequest<Result>;
