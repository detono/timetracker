using FluentValidation;
using TimeTracker.Domain.Entities;

namespace TimeTracker.Application.Activities.Commands.RenameActivity;

public class RenameActivityCommandValidator : AbstractValidator<RenameActivityCommand> {
    public RenameActivityCommandValidator() {
        RuleFor(v => v.Id)
            .NotEmpty().WithMessage("Activity ID is required.");

        RuleFor(v => v.Name)
            .NotEmpty().WithMessage("Activity name is required.")
            .MaximumLength(Activity.MaxNameLength).WithMessage($"Activity name must not exceed {Activity.MaxNameLength} characters.");
    }
}
