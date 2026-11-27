using FluentAssertions;
using Moq;
using TimeTracker.Application.Activities.Commands.CreateActivity;
using TimeTracker.Application.Activities.Commands.RenameActivity;
using TimeTracker.Application.Activities.Commands.ToggleActivityStatus;
using TimeTracker.Application.Activities.Queries.GetActivities;
using TimeTracker.Application.Common.Models;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;
using Xunit;

namespace TimeTracker.Application.UnitTests.Activities;

public class ActivityHandlerTests {
    private readonly Mock<IUnitOfWork> _unitOfWork = new();
    private readonly Mock<IActivityRepository> _activities = new();
    private readonly TestCurrentUserService _employer = new(Guid.NewGuid(), UserRole.Employer);
    private readonly TestCurrentUserService _employee = new(Guid.NewGuid(), UserRole.Employee);

    public ActivityHandlerTests() {
        _unitOfWork.SetupGet(u => u.Activities).Returns(_activities.Object);
    }

    [Fact]
    public async Task Create_AsEmployer_AddsTheActivity() {
        Activity? added = null;
        _activities.Setup(a => a.AddAsync(It.IsAny<Activity>(), It.IsAny<CancellationToken>()))
            .Callback<Activity, CancellationToken>((a, _) => added = a);

        var result = await new CreateActivityCommandHandler(_unitOfWork.Object, _employer)
            .Handle(new CreateActivityCommand(" Sales "), CancellationToken.None);

        result.Succeeded.Should().BeTrue();
        result.Value.Should().Be(added!.Id);
        added.Name.Should().Be("Sales");
        _unitOfWork.Verify(u => u.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Create_AsEmployee_IsForbidden() {
        var result = await new CreateActivityCommandHandler(_unitOfWork.Object, _employee)
            .Handle(new CreateActivityCommand("Sales"), CancellationToken.None);

        result.ErrorType.Should().Be(ResultErrorType.Forbidden);
    }

    [Fact]
    public async Task Create_WithANameThatIsTaken_Conflicts() {
        _activities.Setup(a => a.NameExistsAsync("sales", null, It.IsAny<CancellationToken>())).ReturnsAsync(true);

        var result = await new CreateActivityCommandHandler(_unitOfWork.Object, _employer)
            .Handle(new CreateActivityCommand("sales"), CancellationToken.None);

        result.ErrorType.Should().Be(ResultErrorType.Conflict);
    }

    [Fact]
    public async Task Rename_ToTheNameOfAnotherActivity_Conflicts() {
        var activity = Activity.Create("Sales");
        _activities.Setup(a => a.GetByIdAsync(activity.Id, It.IsAny<CancellationToken>())).ReturnsAsync(activity);
        _activities.Setup(a => a.NameExistsAsync("Support", activity.Id, It.IsAny<CancellationToken>())).ReturnsAsync(true);

        var result = await new RenameActivityCommandHandler(_unitOfWork.Object, _employer)
            .Handle(new RenameActivityCommand(activity.Id, "Support"), CancellationToken.None);

        result.ErrorType.Should().Be(ResultErrorType.Conflict);
        activity.Name.Should().Be("Sales");
    }

    [Fact]
    public async Task Rename_AnUnknownActivity_IsNotFound() {
        var result = await new RenameActivityCommandHandler(_unitOfWork.Object, _employer)
            .Handle(new RenameActivityCommand(Guid.NewGuid(), "Sales"), CancellationToken.None);

        result.ErrorType.Should().Be(ResultErrorType.NotFound);
    }

    [Fact]
    public async Task ToggleStatus_DeactivatesAndActivates() {
        var activity = Activity.Create("Sales");
        _activities.Setup(a => a.GetByIdAsync(activity.Id, It.IsAny<CancellationToken>())).ReturnsAsync(activity);
        var handler = new ToggleActivityStatusCommandHandler(_unitOfWork.Object, _employer);

        (await handler.Handle(new ToggleActivityStatusCommand(activity.Id, false), CancellationToken.None)).Succeeded.Should().BeTrue();
        activity.IsActive.Should().BeFalse();

        (await handler.Handle(new ToggleActivityStatusCommand(activity.Id, true), CancellationToken.None)).Succeeded.Should().BeTrue();
        activity.IsActive.Should().BeTrue();
    }

    [Fact]
    public async Task GetActivities_OnlyEmployersSeeArchivedOnes() {
        _activities.Setup(a => a.GetAllAsync(It.IsAny<bool>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<Activity>());

        (await new GetActivitiesQueryHandler(_unitOfWork.Object, _employee)
            .Handle(new GetActivitiesQuery(IncludeInactive: true), CancellationToken.None)).Succeeded.Should().BeTrue();
        _activities.Verify(a => a.GetAllAsync(false, It.IsAny<CancellationToken>()), Times.Once);

        await new GetActivitiesQueryHandler(_unitOfWork.Object, _employer)
            .Handle(new GetActivitiesQuery(IncludeInactive: true), CancellationToken.None);
        _activities.Verify(a => a.GetAllAsync(true, It.IsAny<CancellationToken>()), Times.Once);
    }
}
