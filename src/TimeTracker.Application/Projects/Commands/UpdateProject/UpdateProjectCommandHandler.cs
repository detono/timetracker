using MediatR;
using TimeTracker.Application.Common.Interfaces;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Application.Projects.Commands.UpdateProject;

public class UpdateProjectCommandHandler(
    IUnitOfWork unitOfWork,
    ICurrentUserService currentUserService
) : IRequestHandler<UpdateProjectCommand, Result> {
    public async Task<Result> Handle(UpdateProjectCommand request, CancellationToken cancellationToken) {
        if (currentUserService.Role != UserRole.Employer) {
            return Result.Failure("Only employers can manage projects.", ResultErrorType.Forbidden);
        }
        
        var project = await unitOfWork.Projects.GetByIdAsync(request.Id, cancellationToken);
        if (project is null) {
            return Result.Failure("Project was not found.", ResultErrorType.NotFound);
        }

        var members = await ProjectRules.ResolveMembersAsync(unitOfWork, request.MemberIds, cancellationToken);
        if (!members.Succeeded) {
            return Result.Failure(members.Error!, members.ErrorType);
        }

        var client = await ProjectRules.ResolveClientAsync(
            unitOfWork, request.ClientId, request.ClientName, project.ClientId, cancellationToken);
        if (!client.Succeeded) {
            return Result.Failure(client.Error!, client.ErrorType);
        }

        project.Update(request.Name, client.Value, request.BudgetHours, request.IsBillable);
        project.SetMembers(members.Value!);

        unitOfWork.Projects.Update(project);
        await unitOfWork.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}