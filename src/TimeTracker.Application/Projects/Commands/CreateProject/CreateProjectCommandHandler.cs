using MediatR;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Projects.Commands.CreateProject;

public class CreateProjectCommandHandler(
    IUnitOfWork unitOfWork,
    ICurrentUserService currentUserService 
) : IRequestHandler<CreateProjectCommand, Result<Guid>> {
    public async Task<Result<Guid>> Handle(CreateProjectCommand request, CancellationToken cancellationToken) {
        if (currentUserService.Role != UserRole.Employer) {
            return Result<Guid>.Failure("Only employers can manage projects.", ResultErrorType.Forbidden);
        }
        
        var members = await ProjectRules.ResolveMembersAsync(unitOfWork, request.MemberIds, cancellationToken);
        if (!members.Succeeded) {
            return Result<Guid>.Failure(members.Error!, members.ErrorType);
        }

        var client = await ProjectRules.ResolveClientAsync(
            unitOfWork, request.ClientId, request.ClientName, currentClientId: null, cancellationToken);
        if (!client.Succeeded) {
            return Result<Guid>.Failure(client.Error!, client.ErrorType);
        }

        var project = Project.Create(request.Name, client.Value, request.BudgetHours, request.IsBillable);
        project.SetMembers(members.Value!);

        await unitOfWork.Projects.AddAsync(project, cancellationToken);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result<Guid>.Success(project.Id);
    }
}