using System.Net;
using FluentAssertions;
using TimeTracker.Application.HourTypes.Dtos;
using TimeTracker.Application.Reports.Queries.GetGroupedHours;
using TimeTracker.Application.Reports.Queries.GetProjectHours;
using Xunit;
using static TimeTracker.API.IntegrationTests.TestApi;

namespace TimeTracker.API.IntegrationTests;

/// <summary>Hours per client and per activity, next to the existing hours per project.</summary>
public class ReportGroupingTests : IClassFixture<CustomWebApplicationFactory> {
    private const string Range = "from=2026-03-01&to=2026-03-31";
    private readonly HttpClient _client;

    public ReportGroupingTests(CustomWebApplicationFactory factory) {
        _client = factory.CreateClient();
    }

    private async Task LogAsync(string token, Guid hourTypeId, Guid? projectId, Guid? activityId, string end) =>
        (await SendAsync(_client, HttpMethod.Post, "/api/timeentries", token, new {
            HourTypeId = hourTypeId, ProjectId = projectId, ActivityId = activityId, WorkDate = "2026-03-10",
            StartTime = "09:00", EndTime = end, BreakMinutes = 0
        })).StatusCode.Should().Be(HttpStatusCode.OK);

    /// <summary>
    /// The employer logs 4h ERP (Thovelko, billable, Sales) and 1h Internal (Support);
    /// the employee 2h Shop (Viallant, billable, no activity) and 1h without a project.
    /// </summary>
    private async Task<(string Token, (Guid Id, string Email, string Token) Employee)> SeedAsync() {
        var tenant = await CreateTenantAsync(_client);
        var token = await LoginAsync(_client, tenant.EmployerEmail, Password);
        var employee = await CreateEmployeeAsync(_client, token);
        var work = (await SendOkAsync<List<HourTypeDto>>(_client, HttpMethod.Get, "/api/hourtypes", token)).First(t => !t.IsLeave).Id;

        var erp = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/projects", token, new { Name = "ERP", ClientName = "Thovelko", IsBillable = true });
        var shop = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/projects", token, new { Name = "Shop", ClientName = "Viallant", IsBillable = true });
        var internalWork = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/projects", token, new { Name = "Internal" });
        var sales = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/activities", token, new { Name = "Sales" });
        var support = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/activities", token, new { Name = "Support" });

        await LogAsync(token, work, erp, sales, "13:00");
        await LogAsync(token, work, internalWork, support, "10:00");
        await LogAsync(employee.Token, work, shop, null, "11:00");
        await LogAsync(employee.Token, work, null, null, "10:00");
        return (token, employee);
    }

    [Fact]
    public async Task HoursPerClientAndPerActivity_AddUpToTheProjectTotal() {
        var (token, _) = await SeedAsync();

        var perClient = await SendOkAsync<List<GroupedHoursLineDto>>(_client, HttpMethod.Get, $"/api/reports/clients?{Range}", token);
        perClient.Select(l => (l.Name, l.ProjectCount, l.BillableHours, l.TotalHours, l.EntryCount)).Should().Equal(
            ("Thovelko", 1, 4d, 4d, 1),
            ("Viallant", 1, 2d, 2d, 1),
            (null, 1, 0d, 2d, 2));

        var perActivity = await SendOkAsync<List<GroupedHoursLineDto>>(_client, HttpMethod.Get, $"/api/reports/activities?{Range}", token);
        perActivity.Select(l => (l.Name, l.ProjectCount, l.BillableHours, l.TotalHours, l.EntryCount)).Should().Equal(
            ("Sales", 1, 4d, 4d, 1),
            ("Support", 1, 0d, 1d, 1),
            (null, 1, 2d, 3d, 2));

        var perProject = await SendOkAsync<List<ProjectHoursLineDto>>(_client, HttpMethod.Get, $"/api/reports/projects?{Range}", token);
        perClient.Sum(l => l.TotalHours).Should().Be(perProject.Sum(l => l.TotalHours)).And.Be(8);
        perActivity.Sum(l => l.TotalHours).Should().Be(8);
    }

    [Fact]
    public async Task GroupedHoursDownloadAsCsv() {
        var (token, _) = await SeedAsync();

        var clients = await SendAsync(_client, HttpMethod.Get, $"/api/reports/clients/csv?{Range}", token);
        clients.Content.Headers.ContentType!.MediaType.Should().Be("text/csv");
        clients.Content.Headers.ContentDisposition!.FileName.Should().Contain("hours-per-client-20260301-20260331");
        var clientRows = (await clients.Content.ReadAsStringAsync()).TrimEnd().Split('\n').Select(r => r.TrimEnd('\r'));
        clientRows.Should().Equal("Client,Projects,BillableHours,Hours,Entries", "Thovelko,1,4,4,1", "Viallant,1,2,2,1", ",1,0,2,2");

        var activities = await (await SendAsync(_client, HttpMethod.Get, $"/api/reports/activities/csv?{Range}", token)).Content.ReadAsStringAsync();
        activities.TrimEnd().Split('\n').Select(r => r.TrimEnd('\r'))
            .Should().Equal("Activity,Projects,BillableHours,Hours,Entries", "Sales,1,4,4,1", "Support,1,0,1,1", ",1,2,3,2");
    }

    [Fact]
    public async Task EmployeesOnlySeeTheirOwnHoursPerClient() {
        var (token, employee) = await SeedAsync();

        var own = await SendOkAsync<List<GroupedHoursLineDto>>(_client, HttpMethod.Get, $"/api/reports/clients?{Range}", employee.Token);
        own.Select(l => (l.Name, l.TotalHours)).Should().Equal(("Viallant", 2d), (null, 1d));

        var employerId = (await SendOkAsync<List<TimeTracker.Application.Users.Dtos.UserDto>>(_client, HttpMethod.Get, "/api/users", token))
            .Single(u => u.Id != employee.Id).Id;
        (await SendAsync(_client, HttpMethod.Get, $"/api/reports/activities?{Range}&userId={employerId}", employee.Token))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }
}
