using FluentValidation;
using TimeTracker.Domain.Entities;

namespace TimeTracker.Application.Clients.Commands.CreateClient;

public class CreateClientCommandValidator : AbstractValidator<CreateClientCommand> {
    public CreateClientCommandValidator() {
        RuleFor(v => v.Name)
            .NotEmpty().WithMessage("Client name is required.")
            .MaximumLength(Client.MaxNameLength).WithMessage($"Client name must not exceed {Client.MaxNameLength} characters.");

        RuleFor(v => v.ExternalId)
            .MaximumLength(ExternalIds.MaxLength).WithMessage($"An external ID can be at most {ExternalIds.MaxLength} characters.");
    }
}
