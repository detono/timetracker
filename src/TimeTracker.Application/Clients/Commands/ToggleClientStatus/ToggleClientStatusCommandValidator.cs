using FluentValidation;

namespace TimeTracker.Application.Clients.Commands.ToggleClientStatus;

public class ToggleClientStatusCommandValidator : AbstractValidator<ToggleClientStatusCommand> {
    public ToggleClientStatusCommandValidator() {
        RuleFor(v => v.Id)
            .NotEmpty().WithMessage("Client ID is required.");
    }
}
