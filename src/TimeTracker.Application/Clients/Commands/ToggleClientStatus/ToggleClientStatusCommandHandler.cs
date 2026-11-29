using MediatR;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Clients.Commands.ToggleClientStatus;

public class ToggleClientStatusCommandHandler(
    IUnitOfWork unitOfWork,
    ICurrentUserService currentUserService
) : IRequestHandler<ToggleClientStatusCommand, Result> {
    public async Task<Result> Handle(ToggleClientStatusCommand request, CancellationToken cancellationToken) {
        if (currentUserService.Role != UserRole.Employer) {
            return Result.Failure("Only employers can manage clients.", ResultErrorType.Forbidden);
        }

        var client = await unitOfWork.Clients.GetByIdAsync(request.Id, cancellationToken);
        if (client is null) {
            return Result.Failure("Client was not found.", ResultErrorType.NotFound);
        }

        if (request.IsActive) client.Activate();
        else client.Deactivate();

        unitOfWork.Clients.Update(client);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
