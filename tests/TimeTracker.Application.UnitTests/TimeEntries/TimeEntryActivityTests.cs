using FluentAssertions;
using Moq;
using TimeTracker.Application.AuditLog;
using TimeTracker.Application.Common.Models;
using TimeTracker.Application.LockedMonths;
using TimeTracker.Application.TimeEntries.Commands.CreateTimeEntry;
using TimeTracker.Application.TimeEntries.Commands.UpdateTimeEntry;
using TimeTracker.Application.TimeEntries.Dtos;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;
using Xunit;

namespace TimeTracker.Application.UnitTests.TimeEntries;

/// <summary>Which activities an entry may be logged on.</summary>
public class TimeEntryActivityTests {
    private readonly Mock<IUnitOfWork> _unitOfWork = new();
    private readonly Mock<IUserRepository> _users = new();
    private readonly Mock<ITimeEntryRepository> _entries = new();
    private readonly Mock<IHourTypeRepository> _hourTypes = new();
    private readonly Mock<IActivityRepository> _activities = new();
    private readonly Mock<ILockedMonthRepository> _lockedMonths = new();
    private readonly Mock<IAuditEntryRepository> _auditEntries = new();
    private readonly HourType _work = HourType.Create(new Dictionary<string, string> { ["en"] = "Work" }, "#932e4a", true);
    private readonly User _user = User.Create("Jane", "Doe", "jane@doe.com", "hash", UserRole.Employee, Guid.NewGuid());
    private readonly Activity _support = Activity.Create("Support");

    public TimeEntryActivityTests() {
        _unitOfWork.SetupGet(u => u.Users).Returns(_users.Object);
        _unitOfWork.SetupGet(u => u.TimeEntries).Returns(_entries.Object);
        _unitOfWork.SetupGet(u => u.HourTypes).Returns(_hourTypes.Object);
        _unitOfWork.SetupGet(u => u.Activities).Returns(_activities.Object);
        _unitOfWork.SetupGet(u => u.LockedMonths).Returns(_lockedMonths.Object);
        _unitOfWork.SetupGet(u => u.AuditEntries).Returns(_auditEntries.Object);
        _lockedMonths.Setup(r => r.GetBetweenAsync(It.IsAny<DateOnly>(), It.IsAny<DateOnly>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Array.Empty<LockedMonth>());
        _hourTypes.Setup(r => r.GetByIdAsync(_work.Id, It.IsAny<CancellationToken>())).ReturnsAsync(_work);
        _users.Setup(r => r.GetByIdAsync(_user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(_user);
        _activities.Setup(r => r.GetByIdAsync(_support.Id, It.IsAny<CancellationToken>())).ReturnsAsync(_support);
    }

    private TestCurrentUserService Me => new(_user.Id, UserRole.Employee);

    private Task<Result<TimeEntryDto>> CreateAsync(Guid? activityId) =>
        new CreateTimeEntryCommandHandler(_unitOfWork.Object, new MonthLocks(_unitOfWork.Object), Me, new AuditTrail(_unitOfWork.Object, Me))
            .Handle(new CreateTimeEntryCommand(null, _work.Id, null, new DateOnly(2026, 9, 14), new TimeOnly(9, 0),
                new TimeOnly(12, 0), 0, null, ActivityId: activityId), CancellationToken.None);

    private Task<Result<TimeEntryDto>> UpdateAsync(TimeEntry entry, Guid? activityId) {
        _entries.Setup(r => r.GetByIdAsync(entry.Id, It.IsAny<CancellationToken>())).ReturnsAsync(entry);
        return new UpdateTimeEntryCommandHandler(_unitOfWork.Object, new MonthLocks(_unitOfWork.Object), Me, new AuditTrail(_unitOfWork.Object, Me))
            .Handle(new UpdateTimeEntryCommand(entry.Id, _work.Id, entry.WorkDate, entry.StartTime, entry.EndTime, 0, null, null,
                ActivityId: activityId), CancellationToken.None);
    }

    private TimeEntry EntryOn(Guid? activityId) =>
        TimeEntry.Create(_user.Id, _work.Id, new DateOnly(2026, 9, 14), new TimeOnly(9, 0), new TimeOnly(12, 0), activityId: activityId);

    [Fact]
    public async Task Create_OnAnActiveActivity_ReturnsItsName() {
        var result = await CreateAsync(_support.Id);

        result.Succeeded.Should().BeTrue();
        result.Value!.ActivityId.Should().Be(_support.Id);
        result.Value.ActivityName.Should().Be("Support");
    }

    [Fact]
    public async Task Create_WithoutActivity_LeavesItEmpty() {
        var result = await CreateAsync(null);

        result.Succeeded.Should().BeTrue();
        result.Value!.ActivityId.Should().BeNull();
        result.Value.ActivityName.Should().BeNull();
    }

    [Fact]
    public async Task Create_OnAnUnknownActivity_Fails() {
        var result = await CreateAsync(Guid.NewGuid());

        result.ErrorType.Should().Be(ResultErrorType.Validation);
        _entries.Verify(r => r.AddAsync(It.IsAny<TimeEntry>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Create_OnAnArchivedActivity_Fails() {
        _support.Deactivate();

        var result = await CreateAsync(_support.Id);

        result.ErrorType.Should().Be(ResultErrorType.Validation);
    }

    [Fact]
    public async Task Update_MayKeepAnActivityThatWasArchivedSince() {
        var entry = EntryOn(_support.Id);
        _support.Deactivate();

        var result = await UpdateAsync(entry, _support.Id);

        result.Succeeded.Should().BeTrue();
        result.Value!.ActivityName.Should().Be("Support");
    }

    [Fact]
    public async Task Update_CannotMoveToAnArchivedActivity() {
        var entry = EntryOn(null);
        _support.Deactivate();

        var result = await UpdateAsync(entry, _support.Id);

        result.ErrorType.Should().Be(ResultErrorType.Validation);
        entry.ActivityId.Should().BeNull();
    }

    [Fact]
    public async Task Update_WithoutActivity_ClearsIt() {
        var entry = EntryOn(_support.Id);

        var result = await UpdateAsync(entry, null);

        result.Succeeded.Should().BeTrue();
        entry.ActivityId.Should().BeNull();
    }
}
