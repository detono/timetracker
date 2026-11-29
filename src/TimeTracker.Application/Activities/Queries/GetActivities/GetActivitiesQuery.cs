using MediatR;
using TimeTracker.Application.Activities.Dtos;
using TimeTracker.Application.Common.Models;

namespace TimeTracker.Application.Activities.Queries.GetActivities;

/// <param name="IncludeInactive">Also the archived ones; only honoured for employers.</param>
public record GetActivitiesQuery(bool IncludeInactive = false) : IRequest<Result<IReadOnlyList<ActivityDto>>>;
