using FluentAssertions;
using Moq;
using TimeTracker.Application.Common.Models;
using TimeTracker.Application.Reports.Queries.GetGroupedHours;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;
using Xunit;

namespace TimeTracker.Application.UnitTests.Reports;

/// <summary>Hours per client and per activity.</summary>
public class GetGroupedHoursQueryHandlerTests {
    private readonly Mock<IUnitOfWork> _unitOfWork = new();
    private readonly Mock<IUserRepository> _users = new();
    private readonly Mock<ITimeEntryRepository> _entries = new();
    private readonly Mock<IProjectRepository> _projects = new();
    private readonly Mock<IClientRepository> _clients = new();
    private readonly Mock<IActivityRepository> _activities = new();

    private static readonly DateOnly Day = new(2026, 11, 2);
    private readonly User _employer = User.Create("Alice", "Boss", "alice@co.com", "hash", UserRole.Employer, Guid.NewGuid());
    private readonly Guid _work = Guid.NewGuid();

    private readonly Client _thovelko = Client.Create("Thovelko");
    private readonly Client _viallant = Client.Create("Viallant");
    private readonly Activity _sales = Activity.Create("Sales");
    private readonly Activity _support = Activity.Create("Support");

    public GetGroupedHoursQueryHandlerTests() {
        _unitOfWork.SetupGet(u => u.Users).Returns(_users.Object);
        _unitOfWork.SetupGet(u => u.TimeEntries).Returns(_entries.Object);
        _unitOfWork.SetupGet(u => u.Projects).Returns(_projects.Object);
        _unitOfWork.SetupGet(u => u.Clients).Returns(_clients.Object);
        _unitOfWork.SetupGet(u => u.Activities).Returns(_activities.Object);
        _users.Setup(r => r.GetAllAsync(It.IsAny<CancellationToken>())).ReturnsAsync(new List<User> { _employer });
        _clients.Setup(r => r.GetAllAsync(true, It.IsAny<CancellationToken>())).ReturnsAsync(new List<Client> { _viallant, _thovelko });
        _activities.Setup(r => r.GetAllAsync(true, It.IsAny<CancellationToken>())).ReturnsAsync(new List<Activity> { _support, _sales });

        var erp = Project.Create("ERP", _thovelko.Id, isBillable: true);
        var contract = Project.Create("Support contract", _thovelko.Id);
        var shop = Project.Create("Shop", _viallant.Id, isBillable: true);
        var internalWork = Project.Create("Internal");
        _projects.Setup(r => r.GetAllAsync(true, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<Project> { erp, contract, shop, internalWork });

        _entries.Setup(r => r.GetForUsersAsync(It.IsAny<IReadOnlyCollection<Guid>>(), Day, Day, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<TimeEntry> {
                Entry(erp, _sales, 9, 13),            // 4h, billable
                Entry(contract, _support, 13, 15),    // 2h
                Entry(shop, null, 15, 18),            // 3h, billable
                Entry(internalWork, _sales, 8, 9),    // 1h
                Entry(null, null, 18, 19, 30)         // 1.5h, no project at all
            });
    }

    private TimeEntry Entry(Project? project, Activity? activity, int from, int to, int extraMinutes = 0) =>
        TimeEntry.Create(_employer.Id, _work, Day, new TimeOnly(from, 0), new TimeOnly(to, extraMinutes),
            projectId: project?.Id, activityId: activity?.Id);

    private Task<Result<IReadOnlyList<GroupedHoursLineDto>>> RunAsync(HoursGrouping by) =>
        new GetGroupedHoursQueryHandler(_unitOfWork.Object, new TestCurrentUserService(_employer.Id, UserRole.Employer))
            .Handle(new GetGroupedHoursQuery(Day, Day, by), CancellationToken.None);

    [Fact]
    public async Task PerClient_CountsProjectsBillableHoursAndEntries_WithTheRestLast() {
        var lines = (await RunAsync(HoursGrouping.Client)).Value!;

        lines.Select(l => (l.Id, l.Name, l.ProjectCount, l.BillableHours, l.EntryCount, l.TotalHours)).Should().Equal(
            (_thovelko.Id, "Thovelko", 2, 4d, 2, 6d),
            (_viallant.Id, "Viallant", 1, 3d, 1, 3d),
            // An internal project and hours without a project both have no client.
            ((Guid?)null, (string?)null, 1, 0d, 2, 2.5d));
    }

    [Fact]
    public async Task PerActivity_CountsProjectsBillableHoursAndEntries_WithTheRestLast() {
        var lines = (await RunAsync(HoursGrouping.Activity)).Value!;

        lines.Select(l => (l.Id, l.Name, l.ProjectCount, l.BillableHours, l.EntryCount, l.TotalHours)).Should().Equal(
            (_sales.Id, "Sales", 2, 4d, 2, 5d),
            (_support.Id, "Support", 1, 0d, 1, 2d),
            ((Guid?)null, (string?)null, 1, 3d, 2, 4.5d));
    }

    [Fact]
    public async Task EveryGrouping_AddsUpToTheSameTotal() {
        (await RunAsync(HoursGrouping.Client)).Value!.Sum(l => l.TotalHours).Should().Be(11.5);
        (await RunAsync(HoursGrouping.Activity)).Value!.Sum(l => l.TotalHours).Should().Be(11.5);
    }

    [Fact]
    public async Task ToBeforeFrom_Fails() {
        var result = await new GetGroupedHoursQueryHandler(_unitOfWork.Object, new TestCurrentUserService(_employer.Id, UserRole.Employer))
            .Handle(new GetGroupedHoursQuery(Day, Day.AddDays(-1), HoursGrouping.Client), CancellationToken.None);

        result.Succeeded.Should().BeFalse();
    }
}
