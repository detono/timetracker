using FluentAssertions;
using Moq;
using TimeTracker.Application.Clients.Commands.CreateClient;
using TimeTracker.Application.Clients.Commands.ToggleClientStatus;
using TimeTracker.Application.Clients.Commands.UpdateClient;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;
using Xunit;

namespace TimeTracker.Application.UnitTests.Clients;

public class ClientCommandHandlerTests {
    private readonly Mock<IUnitOfWork> _unitOfWork = new();
    private readonly Mock<IClientRepository> _clients = new();
    private readonly TestCurrentUserService _employer = new(Guid.NewGuid(), UserRole.Employer);
    private readonly TestCurrentUserService _employee = new(Guid.NewGuid(), UserRole.Employee);

    public ClientCommandHandlerTests() {
        _unitOfWork.SetupGet(u => u.Clients).Returns(_clients.Object);
    }

    [Fact]
    public async Task Create_AsEmployer_AddsTheClient() {
        Client? added = null;
        _clients.Setup(c => c.AddAsync(It.IsAny<Client>(), It.IsAny<CancellationToken>()))
            .Callback<Client, CancellationToken>((c, _) => added = c);

        var result = await new CreateClientCommandHandler(_unitOfWork.Object, _employer)
            .Handle(new CreateClientCommand("Thovelko", "C-1042"), CancellationToken.None);

        result.Succeeded.Should().BeTrue();
        result.Value.Should().Be(added!.Id);
        added.ExternalId.Should().Be("C-1042");
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Create_AsEmployee_IsForbidden() {
        var result = await new CreateClientCommandHandler(_unitOfWork.Object, _employee)
            .Handle(new CreateClientCommand("Thovelko", null), CancellationToken.None);

        result.ErrorType.Should().Be(ResultErrorType.Forbidden);
    }

    [Fact]
    public async Task Create_WithANameThatIsTaken_Conflicts() {
        _clients.Setup(c => c.NameExistsAsync("thovelko", null, It.IsAny<CancellationToken>())).ReturnsAsync(true);

        var result = await new CreateClientCommandHandler(_unitOfWork.Object, _employer)
            .Handle(new CreateClientCommand("thovelko", null), CancellationToken.None);

        result.ErrorType.Should().Be(ResultErrorType.Conflict);
        _clients.Verify(c => c.AddAsync(It.IsAny<Client>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Update_RenamesTheClient() {
        var client = Client.Create("Acme");
        _clients.Setup(c => c.GetByIdAsync(client.Id, It.IsAny<CancellationToken>())).ReturnsAsync(client);

        var result = await new UpdateClientCommandHandler(_unitOfWork.Object, _employer)
            .Handle(new UpdateClientCommand(client.Id, "Acme bv", "A-1"), CancellationToken.None);

        result.Succeeded.Should().BeTrue();
        client.Name.Should().Be("Acme bv");
        client.ExternalId.Should().Be("A-1");
    }

    [Fact]
    public async Task Update_ToTheNameOfAnotherClient_Conflicts() {
        var client = Client.Create("Acme");
        _clients.Setup(c => c.GetByIdAsync(client.Id, It.IsAny<CancellationToken>())).ReturnsAsync(client);
        _clients.Setup(c => c.NameExistsAsync("Viallant", client.Id, It.IsAny<CancellationToken>())).ReturnsAsync(true);

        var result = await new UpdateClientCommandHandler(_unitOfWork.Object, _employer)
            .Handle(new UpdateClientCommand(client.Id, "Viallant", null), CancellationToken.None);

        result.ErrorType.Should().Be(ResultErrorType.Conflict);
        client.Name.Should().Be("Acme");
    }

    [Fact]
    public async Task Update_AnUnknownClient_IsNotFound() {
        var result = await new UpdateClientCommandHandler(_unitOfWork.Object, _employer)
            .Handle(new UpdateClientCommand(Guid.NewGuid(), "Acme", null), CancellationToken.None);

        result.ErrorType.Should().Be(ResultErrorType.NotFound);
    }

    [Fact]
    public async Task ToggleStatus_DeactivatesAndActivates() {
        var client = Client.Create("Acme");
        _clients.Setup(c => c.GetByIdAsync(client.Id, It.IsAny<CancellationToken>())).ReturnsAsync(client);
        var handler = new ToggleClientStatusCommandHandler(_unitOfWork.Object, _employer);

        (await handler.Handle(new ToggleClientStatusCommand(client.Id, false), CancellationToken.None)).Succeeded.Should().BeTrue();
        client.IsActive.Should().BeFalse();

        (await handler.Handle(new ToggleClientStatusCommand(client.Id, true), CancellationToken.None)).Succeeded.Should().BeTrue();
        client.IsActive.Should().BeTrue();
    }
}
