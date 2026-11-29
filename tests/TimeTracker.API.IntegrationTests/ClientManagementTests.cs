using System.Net;
using FluentAssertions;
using TimeTracker.Application.Clients.Dtos;
using TimeTracker.Application.HourTypes.Dtos;
using TimeTracker.Application.Projects.Dtos;
using Xunit;
using static TimeTracker.API.IntegrationTests.TestApi;

namespace TimeTracker.API.IntegrationTests;

public class ClientManagementTests : IClassFixture<CustomWebApplicationFactory> {
    private readonly HttpClient _client;

    public ClientManagementTests(CustomWebApplicationFactory factory) {
        _client = factory.CreateClient();
    }

    private async Task<string> EmployerAsync() {
        var tenant = await CreateTenantAsync(_client);
        return await LoginAsync(_client, tenant.EmployerEmail, Password);
    }

    private Task<List<ClientDto>> ListAsync(string token, bool includeInactive = false) =>
        SendOkAsync<List<ClientDto>>(_client, HttpMethod.Get, $"/api/clients?includeInactive={includeInactive}", token);

    private Task<List<ProjectDto>> ProjectsAsync(string token) =>
        SendOkAsync<List<ProjectDto>>(_client, HttpMethod.Get, "/api/projects?includeInactive=true", token);

    [Fact]
    public async Task EmployerCreatesRenamesAndArchivesClients() {
        var token = await EmployerAsync();
        var clientId = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/clients", token, new { Name = " Thovelko ", ExternalId = "C-1042" });

        (await ListAsync(token)).Should().ContainSingle().Which.Should()
            .Match<ClientDto>(c => c.Id == clientId && c.Name == "Thovelko" && c.ExternalId == "C-1042" && c.IsActive);

        (await SendAsync(_client, HttpMethod.Put, $"/api/clients/{clientId}", token,
            new { Id = clientId, Name = "Thovelko bv", ExternalId = (string?)null })).IsSuccessStatusCode.Should().BeTrue();
        (await ListAsync(token)).Single().Name.Should().Be("Thovelko bv");

        (await SendAsync(_client, HttpMethod.Patch, $"/api/clients/{clientId}/status", token, false)).IsSuccessStatusCode.Should().BeTrue();
        (await ListAsync(token)).Should().BeEmpty();
        (await ListAsync(token, includeInactive: true)).Should().ContainSingle(c => c.Id == clientId && !c.IsActive);
    }

    [Fact]
    public async Task ClientNamesAreUniqueIgnoringCase() {
        var token = await EmployerAsync();
        await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/clients", token, new { Name = "Acme" });
        var otherId = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/clients", token, new { Name = "Viallant" });

        (await SendAsync(_client, HttpMethod.Post, "/api/clients", token, new { Name = " acme " }))
            .StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await SendAsync(_client, HttpMethod.Put, $"/api/clients/{otherId}", token, new { Id = otherId, Name = "ACME" }))
            .StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await SendAsync(_client, HttpMethod.Post, "/api/clients", token, new { Name = "  " }))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task ProjectsPickAClientById_AndOldAppsByName() {
        var token = await EmployerAsync();
        var clientId = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/clients", token, new { Name = "Thovelko" });

        var byId = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/projects", token, new { Name = "Tailored work", ClientId = clientId });
        // An app that still sends the name gets the same client, not a second Thovelko.
        var byName = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/projects", token, new { Name = "Support", ClientName = "thovelko" });
        var newName = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/projects", token, new { Name = "Shop", ClientName = "Viallant" });

        var projects = await ProjectsAsync(token);
        projects.Single(p => p.Id == byId).Should().Match<ProjectDto>(p => p.ClientId == clientId && p.ClientName == "Thovelko");
        projects.Single(p => p.Id == byName).Should().Match<ProjectDto>(p => p.ClientId == clientId && p.ClientName == "Thovelko");
        projects.Single(p => p.Id == newName).ClientName.Should().Be("Viallant");

        var clients = await ListAsync(token);
        clients.Select(c => (c.Name, c.ProjectCount)).Should().BeEquivalentTo(new[] { ("Thovelko", 2), ("Viallant", 1) });

        // Renaming the client renames it on every project.
        (await SendAsync(_client, HttpMethod.Put, $"/api/clients/{clientId}", token, new { Id = clientId, Name = "Thovelko bv" }))
            .IsSuccessStatusCode.Should().BeTrue();
        (await ProjectsAsync(token)).Where(p => p.ClientId == clientId).Should().OnlyContain(p => p.ClientName == "Thovelko bv");
    }

    [Fact]
    public async Task ArchivedClientsStayOnTheirProjects_ButCantBePickedAnew() {
        var token = await EmployerAsync();
        var clientId = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/clients", token, new { Name = "Acme" });
        var projectId = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/projects", token, new { Name = "Website", ClientId = clientId });
        (await SendAsync(_client, HttpMethod.Patch, $"/api/clients/{clientId}/status", token, false)).IsSuccessStatusCode.Should().BeTrue();

        (await SendAsync(_client, HttpMethod.Put, $"/api/projects/{projectId}", token, new { Id = projectId, Name = "Website v2", ClientId = clientId }))
            .IsSuccessStatusCode.Should().BeTrue();
        (await ProjectsAsync(token)).Single(p => p.Id == projectId).ClientName.Should().Be("Acme");

        (await SendAsync(_client, HttpMethod.Post, "/api/projects", token, new { Name = "Shop", ClientId = clientId }))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task ClientsCountThisMonthsHoursOnTheirProjects() {
        var token = await EmployerAsync();
        var work = (await SendOkAsync<List<HourTypeDto>>(_client, HttpMethod.Get, "/api/hourtypes", token)).First(t => !t.IsLeave);
        var clientId = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/clients", token, new { Name = "Acme" });
        var projectId = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/projects", token, new { Name = "Website", ClientId = clientId });

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        (await SendAsync(_client, HttpMethod.Post, "/api/timeentries", token, new {
            HourTypeId = work.Id, ProjectId = projectId, WorkDate = today.ToString("yyyy-MM-dd"),
            StartTime = "09:00", EndTime = "12:30", BreakMinutes = 0
        })).StatusCode.Should().Be(HttpStatusCode.OK);

        (await ListAsync(token)).Single().TotalHoursThisMonth.Should().Be(3.5);
    }

    [Fact]
    public async Task OnlyTheCompanysEmployerSeesAndManagesItsClients() {
        var token = await EmployerAsync();
        var otherToken = await EmployerAsync();
        var employee = await CreateEmployeeAsync(_client, token);
        var clientId = await SendOkAsync<Guid>(_client, HttpMethod.Post, "/api/clients", token, new { Name = "Secret" });

        (await SendAsync(_client, HttpMethod.Get, "/api/clients", employee.Token)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await SendAsync(_client, HttpMethod.Post, "/api/clients", employee.Token, new { Name = "Mine" }))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);

        (await ListAsync(otherToken)).Should().BeEmpty();
        (await SendAsync(_client, HttpMethod.Put, $"/api/clients/{clientId}", otherToken, new { Id = clientId, Name = "Taken" }))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await SendAsync(_client, HttpMethod.Patch, $"/api/clients/{clientId}/status", otherToken, false))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        // Nor can it put another company's client on its own project.
        (await SendAsync(_client, HttpMethod.Post, "/api/projects", otherToken, new { Name = "Steal", ClientId = clientId }))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest);
        // And the same name in another company is a different client.
        (await SendAsync(_client, HttpMethod.Post, "/api/clients", otherToken, new { Name = "Secret" }))
            .StatusCode.Should().Be(HttpStatusCode.OK);
    }
}
