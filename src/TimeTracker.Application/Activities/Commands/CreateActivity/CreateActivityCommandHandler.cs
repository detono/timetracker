using MediatR;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Activities.Commands.CreateActivity;

public class CreateActivityCommandHandler(
    IUnitOfWork unitOfWork,
    ICurrentUserService currentUserService
) : IRequestHandler<CreateActivityCommand, Result<Guid>> {
    public async Task<Result<Guid>> Handle(CreateActivityCommand request, CancellationToken cancellationToken) {
        if (currentUserService.Role != UserRole.Employer) {
            return Result<Guid>.Failure("Only employers can manage activities.", ResultErrorType.Forbidden);
        }

        if (await unitOfWork.Activities.NameExistsAsync(request.Name, cancellationToken: cancellationToken)) {
            return Result<Guid>.Failure("An activity with this name already exists.", ResultErrorType.Conflict);
        }

        var activity = Activity.Create(request.Name);

        await unitOfWork.Activities.AddAsync(activity, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result<Guid>.Success(activity.Id);
    }
}
