using MediatR;
using TimeTracker.Application.Common.Models;

namespace TimeTracker.Application.Activities.Commands.RenameActivity;

/// <summary>Renaming also renames it on every entry logged on it, since entries point to it.</summary>
public record RenameActivityCommand(Guid Id, string Name) : IRequest<Result>;
