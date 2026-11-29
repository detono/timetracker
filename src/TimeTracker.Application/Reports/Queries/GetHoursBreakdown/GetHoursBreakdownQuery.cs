using MediatR;
using TimeTracker.Application.Common.Models;
using TimeTracker.Application.Reports.Queries.GetGroupedHours;
using TimeTracker.Application.Reports.Queries.GetHoursReport;

namespace TimeTracker.Application.Reports.Queries.GetHoursBreakdown;

/// <summary>What the hours per client or activity are spread over: the periods, or the people.</summary>
public enum HoursAcross {
    Period,
    Person
}

/// <summary>
/// The hours worked per client or activity, split per period (how it changes over time) or per
/// person (who works on what), for the people the caller may see. Leave isn't counted, like in
/// <see cref="GetGroupedHoursQuery"/>, so each column adds up to the hours worked in it.
/// </summary>
/// <param name="Grouping">The periods when spread over them; ignored per person.</param>
public record GetHoursBreakdownQuery(
    DateOnly From,
    DateOnly To,
    HoursGrouping By,
    HoursAcross Across,
    ReportGrouping Grouping = ReportGrouping.Week,
    Guid? UserId = null) : IRequest<Result<IReadOnlyList<HoursBreakdownCellDto>>>;

/// <summary>The hours of one client or activity in one period, or of one person.</summary>
/// <param name="Id">The client's or activity's id; null for the hours without one.</param>
/// <param name="ColumnKey">The period's first day (yyyy-MM-dd), or the person's id.</param>
/// <param name="ColumnLabel">The period's label (2026-W45, 2026-11), or the person's name.</param>
public record HoursBreakdownCellDto(
    Guid? Id,
    string? Name,
    string ColumnKey,
    string ColumnLabel,
    double TotalHours);
