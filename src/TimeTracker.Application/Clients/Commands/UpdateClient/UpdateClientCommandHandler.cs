using MediatR;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Clients.Commands.UpdateClient;

public class UpdateClientCommandHandler(
    IUnitOfWork unitOfWork,
    ICurrentUserService currentUserService
) : IRequestHandler<UpdateClientCommand, Result> {
    public async Task<Result> Handle(UpdateClientCommand request, CancellationToken cancellationToken) {
        if (currentUserService.Role != UserRole.Employer) {
            return Result.Failure("Only employers can manage clients.", ResultErrorType.Forbidden);
        }

        var client = await unitOfWork.Clients.GetByIdAsync(request.Id, cancellationToken);
        if (client is null) {
            return Result.Failure("Client was not found.", ResultErrorType.NotFound);
        }

        if (await unitOfWork.Clients.NameExistsAsync(request.Name, client.Id, cancellationToken)) {
            return Result.Failure("A client with this name already exists.", ResultErrorType.Conflict);
        }

        client.Update(request.Name, request.ExternalId);

        unitOfWork.Clients.Update(client);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
