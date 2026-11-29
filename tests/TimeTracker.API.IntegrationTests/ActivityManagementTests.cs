using System.Net;
using System.Net.Http.Json;
using FluentAssertions;
using TimeTracker.Application.Activities.Dtos;
using TimeTracker.Application.HourTypes.Dtos;
using TimeTracker.Application.TimeEntries.Dtos;
using Xunit;
using static TimeTracker.API.IntegrationTests.TestApi;

namespace TimeTracker.API.IntegrationTests;

public class ActivityManagementTests : IClassFixture<CustomWebApplicationFactory> {
    private readonly HttpClient _client;

    public ActivityManagementTests(CustomWebApplicationFactory factory) {
        _client = factory.CreateClient();
    }

    private async Task<string> EmployerAsync() {
        var tenant = await CreateTenantAsync(_client);
        return await LoginAsync(_client, tenant.EmployerEmail, Password);
    }

    private Task<List<ActivityDto>> ListAsync(string token, bool includeInactive = false) =>
        SendOkAsync<List<ActivityDto>>(_client, HttpMethod.Get, $"/api/activities?includeInactive={includeInactive}", token);

    private Task<Guid> AddAsync(string token, string name) =>
        SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/activities", token, new { Name = name });

    private async Task<Guid> WorkTypeAsync(string token) =>
        (await SendOkAsync<List<HourTypeDto>>(_client, HttpMethod.Get, "/api/hourtypes", token)).First(t => !t.IsLeave).Id;

    private Task<HttpResponseMessage> LogAsync(string token, Guid hourTypeId, Guid? activityId, string day = "2026-09-14") =>
        SendAsync(_client, HttpMethod.Post, "/api/timeentries", token, new {
            HourTypeId = hourTypeId, WorkDate = day, StartTime = "09:00", EndTime = "12:00", BreakMinutes = 0, ActivityId = activityId
        });

    [Fact]
    public async Task EmployerAddsRenamesAndArchivesActivities() {
        var token = await EmployerAsync();
        var salesId = await AddAsync(token, " Sales ");
        await AddAsync(token, "Support");

        (await ListAsync(token)).Select(a => a.Name).Should().Equal("Sales", "Support");

        (await SendAsync(_client, HttpMethod.Put, $"/api/activities/{salesId}", token, new { Id = salesId, Name = "Pre-sales" }))
            .IsSuccessStatusCode.Should().BeTrue();
        (await SendAsync(_client, HttpMethod.Patch, $"/api/activities/{salesId}/status", token, false))
            .IsSuccessStatusCode.Should().BeTrue();

        (await ListAsync(token)).Select(a => a.Name).Should().Equal("Support");
        (await ListAsync(token, includeInactive: true)).Should().Contain(a => a.Id == salesId && a.Name == "Pre-sales" && !a.IsActive);
    }

    [Fact]
    public async Task ActivityNamesAreUniqueIgnoringCase() {
        var token = await EmployerAsync();
        await AddAsync(token, "Sales");
        var supportId = await AddAsync(token, "Support");

        (await SendAsync(_client, HttpMethod.Post, "/api/activities", token, new { Name = " SALES " }))
            .StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await SendAsync(_client, HttpMethod.Put, $"/api/activities/{supportId}", token, new { Id = supportId, Name = "sales" }))
            .StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await SendAsync(_client, HttpMethod.Post, "/api/activities", token, new { Name = " " }))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task EmployeesPickActiveActivities_ButDontManageThem() {
        var token = await EmployerAsync();
        var employee = await CreateEmployeeAsync(_client, token);
        await AddAsync(token, "Sales");
        var archivedId = await AddAsync(token, "Old");
        await SendAsync(_client, HttpMethod.Patch, $"/api/activities/{archivedId}/status", token, false);

        (await ListAsync(employee.Token, includeInactive: true)).Select(a => a.Name).Should().Equal("Sales");
        (await SendAsync(_client, HttpMethod.Post, "/api/activities", employee.Token, new { Name = "Mine" }))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await SendAsync(_client, HttpMethod.Patch, $"/api/activities/{archivedId}/status", employee.Token, true))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task EntriesCarryTheirActivity_IntoListsUpdatesAndTheCsv() {
        var token = await EmployerAsync();
        var work = await WorkTypeAsync(token);
        var supportId = await AddAsync(token, "Support");

        var response = await LogAsync(token, work, supportId);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var entry = (await response.Content.ReadFromJsonAsync<TimeEntryDto>())!;
        entry.ActivityName.Should().Be("Support");

        // An activity archived since stays on the entry, and the entry can still be corrected.
        (await SendAsync(_client, HttpMethod.Patch, $"/api/activities/{supportId}/status", token, false)).IsSuccessStatusCode.Should().BeTrue();
        (await SendAsync(_client, HttpMethod.Put, $"/api/timeentries/{entry.Id}", token, new {
            Id = entry.Id, HourTypeId = work, WorkDate = "2026-09-14", StartTime = "09:00", EndTime = "13:00", BreakMinutes = 0,
            ActivityId = supportId
        })).StatusCode.Should().Be(HttpStatusCode.OK);

        var listed = await SendOkAsync<List<TimeEntryDto>>(_client, HttpMethod.Get, "/api/timeentries?from=2026-09-14&to=2026-09-14", token);
        listed.Single().Should().Match<TimeEntryDto>(e => e.ActivityId == supportId && e.ActivityName == "Support" && e.DurationHours == 4);

        // But no new hours on it.
        (await LogAsync(token, work, supportId, "2026-09-15")).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        var csv = await (await SendAsync(_client, HttpMethod.Get, "/api/reports/entries/csv?from=2026-09-14&to=2026-09-14", token))
            .Content.ReadAsStringAsync();
        csv.Split('\n')[1].TrimEnd('\r').Should().EndWith(",Support,");
    }

    [Fact]
    public async Task CompaniesDontSeeOrUseEachOthersActivities() {
        var token = await EmployerAsync();
        var otherToken = await EmployerAsync();
        var secretId = await AddAsync(token, "Secret");

        (await ListAsync(otherToken, includeInactive: true)).Should().BeEmpty();
        (await SendAsync(_client, HttpMethod.Put, $"/api/activities/{secretId}", otherToken, new { Id = secretId, Name = "Taken" }))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await LogAsync(otherToken, await WorkTypeAsync(otherToken), secretId)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        // The same name in another company is a different activity.
        (await SendAsync(_client, HttpMethod.Post, "/api/activities", otherToken, new { Name = "Secret" }))
            .StatusCode.Should().Be(HttpStatusCode.OK);
    }
}
