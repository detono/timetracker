using MediatR;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Activities.Commands.ToggleActivityStatus;

public class ToggleActivityStatusCommandHandler(
    IUnitOfWork unitOfWork,
    ICurrentUserService currentUserService
) : IRequestHandler<ToggleActivityStatusCommand, Result> {
    public async Task<Result> Handle(ToggleActivityStatusCommand request, CancellationToken cancellationToken) {
        if (currentUserService.Role != UserRole.Employer) {
            return Result.Failure("Only employers can manage activities.", ResultErrorType.Forbidden);
        }

        var activity = await unitOfWork.Activities.GetByIdAsync(request.Id, cancellationToken);
        if (activity is null) {
            return Result.Failure("Activity was not found.", ResultErrorType.NotFound);
        }

        if (request.IsActive) activity.Activate();
        else activity.Deactivate();

        unitOfWork.Activities.Update(activity);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
