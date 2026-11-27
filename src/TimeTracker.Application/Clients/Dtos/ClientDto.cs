namespace TimeTracker.Application.Clients.Dtos;

/// <param name="ProjectCount">How many projects are done for this client, archived ones included.</param>
/// <param name="TotalHoursThisMonth">Hours logged this month on this client's projects.</param>
public record ClientDto(
    Guid Id,
    string Name,
    string? ExternalId,
    bool IsActive,
    int ProjectCount,
    double TotalHoursThisMonth
);
