using System.Net;
using FluentAssertions;
using TimeTracker.Application.Company.Dtos;
using TimeTracker.Application.HourTypes.Dtos;
using TimeTracker.Application.LockedMonths;
using TimeTracker.Application.TimeEntries.Dtos;
using TimeTracker.Application.Users.Dtos;
using Xunit;
using static TimeTracker.API.IntegrationTests.TestApi;

namespace TimeTracker.API.IntegrationTests;

/// <summary>The company's lock day: only a date to remind people of, it locks nothing by itself.</summary>
public class MonthLockDayTests(CustomWebApplicationFactory factory) : IClassFixture<CustomWebApplicationFactory> {
    // Far ahead, so it doesn't depend on when the tests run. May 2099 starts on a Friday.
    private const string NextUrl = "/api/locked-months/next?today=2099-06-03";
    private readonly HttpClient _client = factory.CreateClient();

    private async Task<(string Employer, string Employee, UserDto User)> SetUpAsync() {
        var tenant = await CreateTenantAsync(_client);
        var employer = await LoginAsync(_client, tenant.EmployerEmail, Password);
        var email = $"{Guid.NewGuid()}@employee.local";
        var user = await SendOkAsync<UserDto>(_client, HttpMethod.Post, "/api/users", employer, new {
            FirstName = "Eve", LastName = "Test", Email = email, Password, Role = "Employee"
        });
        return (employer, await LoginAsync(_client, email, Password), user);
    }

    private async Task<HttpResponseMessage> SetDayAsync(string employer, int? day) {
        var company = await SendOkAsync<CompanyDto>(_client, HttpMethod.Get, "/api/company", employer);
        return await SendAsync(_client, HttpMethod.Put, "/api/company", employer, company with { MonthLockDay = day });
    }

    private Task<MonthLockInfoDto> NextAsync(string token) =>
        SendOkAsync<MonthLockInfoDto>(_client, HttpMethod.Get, NextUrl, token);

    [Fact]
    public async Task WithoutALockDay_ThereIsNothingToRemindOf() {
        var (_, employee, _) = await SetUpAsync();
        (await NextAsync(employee)).Next.Should().BeNull();
    }

    [Fact]
    public async Task PeopleGetTheMonthItsDateAndTheirOwnMissingDays() {
        var (employer, employee, _) = await SetUpAsync();
        (await SetDayAsync(employer, 5)).StatusCode.Should().Be(HttpStatusCode.OK);
        var work = (await SendOkAsync<List<HourTypeDto>>(_client, HttpMethod.Get, "/api/hourtypes", employee)).First(t => !t.IsLeave);
        await SendOkAsync<TimeEntryDto>(_client, HttpMethod.Post, "/api/timeentries", employee, new {
            HourTypeId = work.Id, WorkDate = "2099-05-04", StartTime = "09:00", EndTime = "17:00", BreakMinutes = 30
        });

        var next = (await NextAsync(employee)).Next!;
        next.Year.Should().Be(2099);
        next.Month.Should().Be(5);
        next.LocksOn.Should().Be(new DateOnly(2099, 6, 5));
        next.MissingDays.Should().HaveCount(20).And.NotContain(new DateOnly(2099, 5, 4));
    }

    [Fact]
    public async Task ItLocksNothing_AndALockedMonthIsNoLongerNext() {
        var (employer, employee, _) = await SetUpAsync();
        await SetDayAsync(employer, 5);
        (await SendOkAsync<List<LockedMonthDto>>(_client, HttpMethod.Get, "/api/locked-months", employee)).Should().BeEmpty();

        await SendOkAsync<LockedMonthDto>(_client, HttpMethod.Put, "/api/locked-months/2025/9", employer);
        (await SendOkAsync<MonthLockInfoDto>(_client, HttpMethod.Get, "/api/locked-months/next?today=2025-10-02", employee))
            .Next!.Month.Should().Be(10);
    }

    [Fact]
    public async Task SomeoneWhoDoesntTrackHours_IsntReminded() {
        var (employer, employee, user) = await SetUpAsync();
        await SetDayAsync(employer, 5);
        (await SendAsync(_client, HttpMethod.Put, $"/api/users/{user.Id}/tracks-hours", employer, new { TracksHours = false }))
            .IsSuccessStatusCode.Should().BeTrue();
        (await NextAsync(employee)).Next.Should().BeNull();
    }

    [Fact]
    public async Task LeavingItOutKeepsIt_ZeroSwitchesItOff_AndOtherDaysAreRefused() {
        var (employer, employee, _) = await SetUpAsync();
        await SetDayAsync(employer, 28);
        await SetDayAsync(employer, null);
        (await SendOkAsync<CompanyDto>(_client, HttpMethod.Get, "/api/company", employer)).MonthLockDay.Should().Be(28);

        (await SetDayAsync(employer, 29)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await SetDayAsync(employer, -1)).StatusCode.Should().Be(HttpStatusCode.BadRequest);

        await SetDayAsync(employer, 0);
        (await SendOkAsync<CompanyDto>(_client, HttpMethod.Get, "/api/company", employer)).MonthLockDay.Should().BeNull();
        (await NextAsync(employee)).Next.Should().BeNull();
    }
}
