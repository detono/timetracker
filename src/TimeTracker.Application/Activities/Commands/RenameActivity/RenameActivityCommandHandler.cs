using MediatR;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Activities.Commands.RenameActivity;

public class RenameActivityCommandHandler(
    IUnitOfWork unitOfWork,
    ICurrentUserService currentUserService
) : IRequestHandler<RenameActivityCommand, Result> {
    public async Task<Result> Handle(RenameActivityCommand request, CancellationToken cancellationToken) {
        if (currentUserService.Role != UserRole.Employer) {
            return Result.Failure("Only employers can manage activities.", ResultErrorType.Forbidden);
        }

        var activity = await unitOfWork.Activities.GetByIdAsync(request.Id, cancellationToken);
        if (activity is null) {
            return Result.Failure("Activity was not found.", ResultErrorType.NotFound);
        }

        if (await unitOfWork.Activities.NameExistsAsync(request.Name, activity.Id, cancellationToken)) {
            return Result.Failure("An activity with this name already exists.", ResultErrorType.Conflict);
        }

        activity.Rename(request.Name);

        unitOfWork.Activities.Update(activity);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
