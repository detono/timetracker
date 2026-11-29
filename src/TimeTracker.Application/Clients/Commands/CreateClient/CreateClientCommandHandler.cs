using MediatR;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Clients.Commands.CreateClient;

public class CreateClientCommandHandler(
    IUnitOfWork unitOfWork,
    ICurrentUserService currentUserService
) : IRequestHandler<CreateClientCommand, Result<Guid>> {
    public async Task<Result<Guid>> Handle(CreateClientCommand request, CancellationToken cancellationToken) {
        if (currentUserService.Role != UserRole.Employer) {
            return Result<Guid>.Failure("Only employers can manage clients.", ResultErrorType.Forbidden);
        }

        if (await unitOfWork.Clients.NameExistsAsync(request.Name, cancellationToken: cancellationToken)) {
            return Result<Guid>.Failure("A client with this name already exists.", ResultErrorType.Conflict);
        }

        var client = Client.Create(request.Name, request.ExternalId);

        await unitOfWork.Clients.AddAsync(client, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result<Guid>.Success(client.Id);
    }
}
