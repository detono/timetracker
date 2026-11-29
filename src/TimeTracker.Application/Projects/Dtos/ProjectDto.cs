namespace TimeTracker.Application.Projects.Dtos;

/// <param name="ClientName">The client's name, kept next to <paramref name="ClientId"/> for older apps.</param>
/// <param name="MemberIds">
/// Who may log hours on it; empty means everyone. Only filled in for employers.
/// </param>
/// <param name="CanLog">Whether the caller may log their own hours on it.</param>
public record ProjectDto(
    Guid Id,
    string Name,
    Guid? ClientId,
    string? ClientName,
    bool IsActive,
    double TotalHoursLifetime,
    double TotalHoursThisMonth,
    decimal? BudgetHours,
    bool IsBillable,
    IReadOnlyList<Guid> MemberIds,
    bool CanLog
);
