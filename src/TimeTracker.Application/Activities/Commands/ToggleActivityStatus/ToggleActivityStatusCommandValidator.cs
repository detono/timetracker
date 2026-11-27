using FluentValidation;

namespace TimeTracker.Application.Activities.Commands.ToggleActivityStatus;

public class ToggleActivityStatusCommandValidator : AbstractValidator<ToggleActivityStatusCommand> {
    public ToggleActivityStatusCommandValidator() {
        RuleFor(v => v.Id)
            .NotEmpty().WithMessage("Activity ID is required.");
    }
}
