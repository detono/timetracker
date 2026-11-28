using FluentAssertions;
using Moq;
using TimeTracker.Application.Common.Models;
using TimeTracker.Application.Reports.Queries.GetGroupedHours;
using TimeTracker.Application.Reports.Queries.GetHoursBreakdown;
using TimeTracker.Application.Reports.Queries.GetHoursReport;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Enums;
using TimeTracker.Domain.Interfaces;
using Xunit;

namespace TimeTracker.Application.UnitTests.Reports;

/// <summary>Hours per client and per activity, in total and per period or person.</summary>
public class GetGroupedHoursQueryHandlerTests {
    private readonly Mock<IUnitOfWork> _unitOfWork = new();
    private readonly Mock<IUserRepository> _users = new();
    private readonly Mock<ITimeEntryRepository> _entries = new();
    private readonly Mock<IProjectRepository> _projects = new();
    private readonly Mock<IClientRepository> _clients = new();
    private readonly Mock<IActivityRepository> _activities = new();
    private readonly Mock<IHourTypeRepository> _hourTypes = new();

    private static readonly DateOnly Day = new(2026, 11, 2);
    private static readonly DateOnly NextWeek = Day.AddDays(7);
    private readonly User _employer = User.Create("Alice", "Boss", "alice@co.com", "hash", UserRole.Employer, Guid.NewGuid());
    private readonly User _employee = User.Create("Bob", "Worker", "bob@co.com", "hash", UserRole.Employee, Guid.NewGuid());
    private readonly HourType _work = HourType.Create(new Dictionary<string, string> { { "en", "Work" } }, "#1d9e75", true);
    private readonly HourType _holiday = HourType.Create(new Dictionary<string, string> { { "en", "Holiday" } }, "#378add", false);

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
        _unitOfWork.SetupGet(u => u.HourTypes).Returns(_hourTypes.Object);
        _holiday.SetLeaveOptions(isLeave: true, deductsFromBalance: true);
        _hourTypes.Setup(r => r.GetAllAsync(true, It.IsAny<CancellationToken>())).ReturnsAsync(new List<HourType> { _work, _holiday });
        _users.Setup(r => r.GetAllAsync(It.IsAny<CancellationToken>())).ReturnsAsync(new List<User> { _employer, _employee });
        _clients.Setup(r => r.GetAllAsync(true, It.IsAny<CancellationToken>())).ReturnsAsync(new List<Client> { _viallant, _thovelko });
        _activities.Setup(r => r.GetAllAsync(true, It.IsAny<CancellationToken>())).ReturnsAsync(new List<Activity> { _support, _sales });

        var erp = Project.Create("ERP", _thovelko.Id, isBillable: true);
        var contract = Project.Create("Support contract", _thovelko.Id);
        var shop = Project.Create("Shop", _viallant.Id, isBillable: true);
        var internalWork = Project.Create("Internal");
        _projects.Setup(r => r.GetAllAsync(true, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<Project> { erp, contract, shop, internalWork });

        _entries.Setup(r => r.GetForUsersAsync(It.IsAny<IReadOnlyCollection<Guid>>(), Day, NextWeek, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new List<TimeEntry> {
                Entry(erp, _sales, 9, 13),            // 4h, billable
                Entry(contract, _support, 13, 15),    // 2h
                Entry(shop, null, 15, 18),            // 3h, billable
                Entry(internalWork, _sales, 8, 9),    // 1h
                Entry(null, null, 18, 19, 30),        // 1.5h, no project at all
                // A day off isn't time spent on a client or activity, so none of the splits count it.
                TimeEntry.Create(_employee.Id, _holiday.Id, Day, new TimeOnly(9, 0), new TimeOnly(17, 0)),
                // Bob's only worked hour, the week after.
                TimeEntry.Create(_employee.Id, _work.Id, NextWeek, new TimeOnly(9, 0), new TimeOnly(10, 0), activityId: _support.Id)
            });
    }

    private TimeEntry Entry(Project? project, Activity? activity, int from, int to, int extraMinutes = 0) =>
        TimeEntry.Create(_employer.Id, _work.Id, Day, new TimeOnly(from, 0), new TimeOnly(to, extraMinutes),
            projectId: project?.Id, activityId: activity?.Id);

    private Task<Result<IReadOnlyList<GroupedHoursLineDto>>> RunAsync(HoursGrouping by) =>
        new GetGroupedHoursQueryHandler(_unitOfWork.Object, new TestCurrentUserService(_employer.Id, UserRole.Employer))
            .Handle(new GetGroupedHoursQuery(Day, NextWeek, by), CancellationToken.None);

    [Fact]
    public async Task PerClient_CountsProjectsBillableHoursAndEntries_WithTheRestLast() {
        var lines = (await RunAsync(HoursGrouping.Client)).Value!;

        lines.Select(l => (l.Id, l.Name, l.ProjectCount, l.BillableHours, l.EntryCount, l.TotalHours)).Should().Equal(
            (_thovelko.Id, "Thovelko", 2, 4d, 2, 6d),
            (_viallant.Id, "Viallant", 1, 3d, 1, 3d),
            // An internal project and hours without a project both have no client.
            ((Guid?)null, (string?)null, 1, 0d, 3, 3.5d));
    }

    [Fact]
    public async Task PerActivity_CountsProjectsBillableHoursAndEntries_WithTheRestLast() {
        var lines = (await RunAsync(HoursGrouping.Activity)).Value!;

        lines.Select(l => (l.Id, l.Name, l.ProjectCount, l.BillableHours, l.EntryCount, l.TotalHours)).Should().Equal(
            (_sales.Id, "Sales", 2, 4d, 2, 5d),
            (_support.Id, "Support", 1, 0d, 2, 3d),
            ((Guid?)null, (string?)null, 1, 3d, 2, 4.5d));
    }

    [Fact]
    public async Task EveryGrouping_AddsUpToTheHoursWorked_LeaveLeftOut() {
        (await RunAsync(HoursGrouping.Client)).Value!.Sum(l => l.TotalHours).Should().Be(12.5);
        (await RunAsync(HoursGrouping.Activity)).Value!.Sum(l => l.TotalHours).Should().Be(12.5);
    }

    private Task<Result<IReadOnlyList<HoursBreakdownCellDto>>> BreakdownAsync(HoursGrouping by, HoursAcross across) =>
        new GetHoursBreakdownQueryHandler(_unitOfWork.Object, new TestCurrentUserService(_employer.Id, UserRole.Employer))
            .Handle(new GetHoursBreakdownQuery(Day, NextWeek, by, across, ReportGrouping.Week), CancellationToken.None);

    [Fact]
    public async Task Breakdown_PerWeek_SplitsEachActivityOverThePeriods() {
        var cells = (await BreakdownAsync(HoursGrouping.Activity, HoursAcross.Period)).Value!;

        cells.Select(c => (c.Name, c.ColumnKey, c.ColumnLabel, c.TotalHours)).Should().Equal(
            ("Sales", "2026-11-02", "2026-W45", 5d),
            ("Support", "2026-11-02", "2026-W45", 2d),
            ((string?)null, "2026-11-02", "2026-W45", 4.5d),
            ("Support", "2026-11-09", "2026-W46", 1d));
    }

    [Fact]
    public async Task Breakdown_PerPerson_SplitsEachClientOverThePeople() {
        var cells = (await BreakdownAsync(HoursGrouping.Client, HoursAcross.Person)).Value!;

        cells.Select(c => (c.Name, c.ColumnKey, c.ColumnLabel, c.TotalHours)).Should().Equal(
            ("Thovelko", _employer.Id.ToString(), "Alice Boss", 6d),
            ("Viallant", _employer.Id.ToString(), "Alice Boss", 3d),
            ((string?)null, _employer.Id.ToString(), "Alice Boss", 2.5d),
            ((string?)null, _employee.Id.ToString(), "Bob Worker", 1d));
    }

    [Fact]
    public async Task Breakdown_ToBeforeFrom_Fails() {
        var result = await new GetHoursBreakdownQueryHandler(_unitOfWork.Object, new TestCurrentUserService(_employer.Id, UserRole.Employer))
            .Handle(new GetHoursBreakdownQuery(Day, Day.AddDays(-1), HoursGrouping.Client, HoursAcross.Period, ReportGrouping.Week),
                CancellationToken.None);

        result.Succeeded.Should().BeFalse();
    }

    [Fact]
    public async Task ToBeforeFrom_Fails() {
        var result = await new GetGroupedHoursQueryHandler(_unitOfWork.Object, new TestCurrentUserService(_employer.Id, UserRole.Employer))
            .Handle(new GetGroupedHoursQuery(Day, Day.AddDays(-1), HoursGrouping.Client), CancellationToken.None);

        result.Succeeded.Should().BeFalse();
    }
}
