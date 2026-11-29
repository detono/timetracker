namespace TimeTracker.Application.Company.Dtos;

/// <param name="CountryCode">ISO 3166-1 alpha-2, e.g. "BE"; decides which public holidays apply.</param>
/// <param name="Region">ISO 3166-2, e.g. "DE-BY", for countries with regional holidays.</param>
/// <param name="CopyEmployersOnLeaveRequests">Employers also get leave request emails that a supervisor handles.</param>
/// <param name="MonthLockDay">Until which day of the next month people can complete a month; null for none.</param>
public record CompanyDto(
    string Name,
    string? Street,
    string? PostalCode,
    string? City,
    string? CountryCode,
    string? Region,
    bool CopyEmployersOnLeaveRequests = false,
    int? MonthLockDay = null);
