using MediatR;
using TimeTracker.Application.Common.Models;

namespace TimeTracker.Application.Activities.Commands.CreateActivity;

public record CreateActivityCommand(string Name) : IRequest<Result<Guid>>;
