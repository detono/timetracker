using System.Net;
using System.Net.Http.Json;
using FluentAssertions;
using TimeTracker.Application.HourTypes.Dtos;
using TimeTracker.Application.LeaveRequests.Dtos;
using TimeTracker.Application.Notifications;
using TimeTracker.Application.Users.Dtos;
using Xunit;
using static TimeTracker.API.IntegrationTests.TestApi;

namespace TimeTracker.API.IntegrationTests;

/// <summary>
/// The feed the mobile app looks at now and then: what other people did that concerns you.
/// </summary>
public class NotificationFeedTests(CustomWebApplicationFactory factory) : IClassFixture<CustomWebApplicationFactory> {
    private readonly HttpClient _client = factory.CreateClient();

    private record Company(string Employer, string Employee, string Supervisor, Guid HourTypeId);

    private async Task<(string Token, UserDto User)> AddAsync(string employer, string name, string role = "Employee") {
        var email = $"{Guid.NewGuid()}@employee.local";
        var user = await SendOkAsync<UserDto>(_client, HttpMethod.Post, "/api/users", employer, new {
            FirstName = name, LastName = "Test", Email = email, Password, Role = role
        });
        return (await LoginAsync(_client, email, Password), user);
    }

    private async Task<Company> SetUpAsync(bool supervised = false) {
        var tenant = await CreateTenantAsync(_client);
        var employer = await LoginAsync(_client, tenant.EmployerEmail, Password);
        var (employeeToken, employee) = await AddAsync(employer, "Eve");
        var (supervisorToken, supervisor) = await AddAsync(employer, "Sam");
        if (supervised) {
            var response = await SendAsync(_client, HttpMethod.Post, $"/api/users/{employee.Id}/supervisor?approvesLeave=true", employer, supervisor.Id);
            response.IsSuccessStatusCode.Should().BeTrue(await response.Content.ReadAsStringAsync());
        }

        var types = await SendOkAsync<List<HourTypeDto>>(_client, HttpMethod.Get, "/api/hourtypes", employer);
        return new Company(employer, employeeToken, supervisorToken, types.First(t => t.DeductsFromLeaveBalance).Id);
    }

    // A Monday, well in the future.
    private async Task<LeaveRequestDto> RequestAsync(Company company, string date = "2099-06-01") =>
        await SendOkAsync<LeaveRequestDto>(_client, HttpMethod.Post, "/api/leave-requests", company.Employee,
            new { company.HourTypeId, StartDate = date, EndDate = date });

    private Task<List<NotificationDto>> FeedAsync(string token) =>
        SendOkAsync<List<NotificationDto>>(_client, HttpMethod.Get, "/api/notifications", token);

    private async Task DecideAsync(string token, Guid id, string decision) =>
        (await SendAsync(_client, HttpMethod.Post, $"/api/leave-requests/{id}/{decision}", token, new { })).StatusCode
        .Should().Be(HttpStatusCode.OK);

    [Fact]
    public async Task ARequest_IsNewsForWhoDecides_NotForTheRequester() {
        var company = await SetUpAsync();
        var request = await RequestAsync(company);

        (await FeedAsync(company.Employer)).Should().ContainSingle().Which.Should().Match<NotificationDto>(n =>
            n.Kind == "LeaveRequested" && n.LeaveRequestId == request.Id && n.PersonName == "Eve Test"
            && n.StartDate == new DateOnly(2099, 6, 1) && n.EndDate == new DateOnly(2099, 6, 1));
        (await FeedAsync(company.Employee)).Should().BeEmpty();
        (await FeedAsync(company.Supervisor)).Should().BeEmpty();
    }

    [Fact]
    public async Task WithASupervisorWhoApproves_TheyGetIt_AndNotTheEmployer() {
        var company = await SetUpAsync(supervised: true);
        await RequestAsync(company);

        (await FeedAsync(company.Supervisor)).Should().ContainSingle(n => n.Kind == "LeaveRequested");
        (await FeedAsync(company.Employer)).Should().BeEmpty();
    }

    [Theory]
    [InlineData("approve", "LeaveApproved")]
    [InlineData("reject", "LeaveRejected")]
    public async Task ADecision_IsNewsForTheRequester_AndTheRequestIsNoLongerNews(string decision, string kind) {
        var company = await SetUpAsync();
        var request = await RequestAsync(company);
        await DecideAsync(company.Employer, request.Id, decision);

        (await FeedAsync(company.Employee)).Should().ContainSingle(n => n.Kind == kind && n.LeaveRequestId == request.Id);
        (await FeedAsync(company.Employer)).Should().BeEmpty("there's nothing left to decide");
    }

    [Fact]
    public async Task RevokedLeave_IsNews_AndTheEarlierApprovalNoLonger() {
        var company = await SetUpAsync();
        var request = await RequestAsync(company);
        await DecideAsync(company.Employer, request.Id, "approve");
        await DecideAsync(company.Employer, request.Id, "cancel");

        (await FeedAsync(company.Employee)).Should().ContainSingle().Which.Kind.Should().Be("LeaveCancelled");
    }

    [Fact]
    public async Task WithdrawingYourOwnRequest_IsNoNewsToAnyone() {
        var company = await SetUpAsync();
        var request = await RequestAsync(company);
        await DecideAsync(company.Employee, request.Id, "cancel");

        (await FeedAsync(company.Employee)).Should().BeEmpty();
        (await FeedAsync(company.Employer)).Should().BeEmpty();
    }

    [Fact]
    public async Task ARefusedChange_LeavesNoNews() {
        var company = await SetUpAsync();
        var request = await RequestAsync(company);
        await DecideAsync(company.Employer, request.Id, "reject");
        (await SendAsync(_client, HttpMethod.Post, $"/api/leave-requests/{request.Id}/approve", company.Employer, new { }))
            .StatusCode.Should().Be(HttpStatusCode.Conflict);

        (await FeedAsync(company.Employee)).Should().ContainSingle().Which.Kind.Should().Be("LeaveRejected");
    }

    [Fact]
    public async Task NobodySeesAnotherCompanysNews_AndItNeedsASignIn() {
        var company = await SetUpAsync();
        var other = await SetUpAsync();
        await RequestAsync(company);

        (await FeedAsync(other.Employer)).Should().BeEmpty();
        (await _client.GetAsync("/api/notifications")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await SendAsync(_client, HttpMethod.Get, "/api/notifications", await LoginAsAdminAsync(_client))).StatusCode
            .Should().Be(HttpStatusCode.Forbidden, "platform admins have no company");
    }

    [Fact]
    public async Task NewestFirst() {
        var company = await SetUpAsync();
        await RequestAsync(company);
        var second = await RequestAsync(company, "2099-06-02");

        var feed = await FeedAsync(company.Employer);
        feed.Should().HaveCount(2);
        feed[0].LeaveRequestId.Should().Be(second.Id);
    }
}
