using FluentValidation;
using TimeTracker.Domain.Entities;

namespace TimeTracker.Application.Activities.Commands.CreateActivity;

public class CreateActivityCommandValidator : AbstractValidator<CreateActivityCommand> {
    public CreateActivityCommandValidator() {
        RuleFor(v => v.Name)
            .NotEmpty().WithMessage("Activity name is required.")
            .MaximumLength(Activity.MaxNameLength).WithMessage($"Activity name must not exceed {Activity.MaxNameLength} characters.");
    }
}
