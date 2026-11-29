using FluentAssertions;
using Moq;
using TimeTracker.Application.Common.Models;
using TimeTracker.Application.Projects.Commands.CreateProject;
using TimeTracker.Application.Projects.Commands.UpdateProject;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;
using Xunit;

namespace TimeTracker.Application.UnitTests.Projects;

/// <summary>How creating and changing a project picks its client.</summary>
public class ProjectClientTests {
    private readonly Mock<IUnitOfWork> _unitOfWork = new();
    private readonly Mock<IProjectRepository> _projects = new();
    private readonly Mock<IClientRepository> _clients = new();
    private readonly TestCurrentUserService _employer = new(Guid.NewGuid(), UserRole.Employer);
    private Project? _added;

    public ProjectClientTests() {
        _unitOfWork.SetupGet(u => u.Projects).Returns(_projects.Object);
        _unitOfWork.SetupGet(u => u.Clients).Returns(_clients.Object);
        _projects.Setup(p => p.AddAsync(It.IsAny<Project>(), It.IsAny<CancellationToken>()))
            .Callback<Project, CancellationToken>((p, _) => _added = p);
    }

    private Task<Result<Guid>> CreateAsync(string? clientName = null, Guid? clientId = null) =>
        new CreateProjectCommandHandler(_unitOfWork.Object, _employer)
            .Handle(new CreateProjectCommand("Website", clientName, ClientId: clientId), CancellationToken.None);

    [Fact]
    public async Task WithAClientId_UsesThatClient() {
        var client = Client.Create("Thovelko");
        _clients.Setup(c => c.GetByIdAsync(client.Id, It.IsAny<CancellationToken>())).ReturnsAsync(client);

        var result = await CreateAsync(clientId: client.Id);

        result.Succeeded.Should().BeTrue();
        _added!.ClientId.Should().Be(client.Id);
        _clients.Verify(c => c.AddAsync(It.IsAny<Client>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task WithAnUnknownClientId_Fails() {
        var result = await CreateAsync(clientId: Guid.NewGuid());

        result.Succeeded.Should().BeFalse();
        result.ErrorType.Should().Be(ResultErrorType.Validation);
        _added.Should().BeNull();
    }

    [Fact]
    public async Task WithAnInactiveClientId_Fails() {
        var client = Client.Create("Acme");
        client.Deactivate();
        _clients.Setup(c => c.GetByIdAsync(client.Id, It.IsAny<CancellationToken>())).ReturnsAsync(client);

        var result = await CreateAsync(clientId: client.Id);

        result.Succeeded.Should().BeFalse();
        result.ErrorType.Should().Be(ResultErrorType.Validation);
    }

    [Fact]
    public async Task WithTheNameOfAnExistingClient_ReusesIt() {
        var client = Client.Create("Thovelko");
        _clients.Setup(c => c.FindByNameAsync("  thovelko ", It.IsAny<CancellationToken>())).ReturnsAsync(client);

        var result = await CreateAsync(clientName: "  thovelko ");

        result.Succeeded.Should().BeTrue();
        _added!.ClientId.Should().Be(client.Id);
        _clients.Verify(c => c.AddAsync(It.IsAny<Client>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task WithANewName_CreatesTheClient() {
        Client? created = null;
        _clients.Setup(c => c.AddAsync(It.IsAny<Client>(), It.IsAny<CancellationToken>()))
            .Callback<Client, CancellationToken>((c, _) => created = c);

        var result = await CreateAsync(clientName: " Viallant ");

        result.Succeeded.Should().BeTrue();
        created!.Name.Should().Be("Viallant");
        _added!.ClientId.Should().Be(created.Id);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("   ")]
    public async Task WithoutAClient_LeavesItEmpty(string? clientName) {
        var result = await CreateAsync(clientName: clientName);

        result.Succeeded.Should().BeTrue();
        _added!.ClientId.Should().BeNull();
        _clients.Verify(c => c.AddAsync(It.IsAny<Client>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Update_MayKeepAClientThatWasDeactivatedSince() {
        var client = Client.Create("Acme");
        var project = Project.Create("Website", client.Id);
        client.Deactivate();
        _clients.Setup(c => c.GetByIdAsync(client.Id, It.IsAny<CancellationToken>())).ReturnsAsync(client);
        _projects.Setup(p => p.GetByIdAsync(project.Id, It.IsAny<CancellationToken>())).ReturnsAsync(project);

        var result = await new UpdateProjectCommandHandler(_unitOfWork.Object, _employer)
            .Handle(new UpdateProjectCommand(project.Id, "Website v2", null, ClientId: client.Id), CancellationToken.None);

        result.Succeeded.Should().BeTrue();
        project.ClientId.Should().Be(client.Id);
        project.Name.Should().Be("Website v2");
    }

    [Fact]
    public async Task Update_CannotMoveToAnInactiveClient() {
        var inactive = Client.Create("Acme");
        inactive.Deactivate();
        var project = Project.Create("Website");
        _clients.Setup(c => c.GetByIdAsync(inactive.Id, It.IsAny<CancellationToken>())).ReturnsAsync(inactive);
        _projects.Setup(p => p.GetByIdAsync(project.Id, It.IsAny<CancellationToken>())).ReturnsAsync(project);

        var result = await new UpdateProjectCommandHandler(_unitOfWork.Object, _employer)
            .Handle(new UpdateProjectCommand(project.Id, "Website", null, ClientId: inactive.Id), CancellationToken.None);

        result.Succeeded.Should().BeFalse();
        result.ErrorType.Should().Be(ResultErrorType.Validation);
        project.ClientId.Should().BeNull();
    }
}
