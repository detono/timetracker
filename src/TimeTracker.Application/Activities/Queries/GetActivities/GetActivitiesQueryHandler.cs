using MediatR;
using TimeTracker.Application.Activities.Dtos;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Activities.Queries.GetActivities;

/// <summary>Everyone can list the activities, since they pick one when logging hours.</summary>
public class GetActivitiesQueryHandler(
    IUnitOfWork unitOfWork,
    ICurrentUserService currentUserService
) : IRequestHandler<GetActivitiesQuery, Result<IReadOnlyList<ActivityDto>>> {
    public async Task<Result<IReadOnlyList<ActivityDto>>> Handle(GetActivitiesQuery request, CancellationToken cancellationToken) {
        var includeInactive = request.IncludeInactive && currentUserService.Role == UserRole.Employer;
        var activities = await unitOfWork.Activities.GetAllAsync(includeInactive, cancellationToken);

        return Result<IReadOnlyList<ActivityDto>>.Success(activities.Select(ActivityDto.From).ToList());
    }
}
