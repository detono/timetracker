using FluentAssertions;
using TimeTracker.Application.LockedMonths;
using TimeTracker.Domain.Entities;
using Xunit;

namespace TimeTracker.Application.UnitTests.LockedMonths;

public class NextMonthLockTests {
    private static readonly DateOnly Always = new(2020, 1, 1);
    private static DateOnly Day(string date) => DateOnly.Parse(date);

    private static (int Year, int Month, DateOnly On)? Next(int lockDay, string today, params (int, int)[] locked) =>
        NextMonthLock.Find(lockDay, Day(today), locked.ToHashSet()) is { } n ? (n.Year, n.Month, n.LocksOn) : null;

    [Theory]
    [InlineData("2026-11-01", 2026, 10, "2026-11-05")] // last month can still be changed
    [InlineData("2026-11-05", 2026, 10, "2026-11-05")] // up to and including the day itself
    [InlineData("2026-11-06", 2026, 11, "2026-12-05")]
    [InlineData("2026-01-03", 2025, 12, "2026-01-05")] // over the year's end
    [InlineData("2026-12-20", 2026, 12, "2027-01-05")]
    public void FindsTheMonthThatLocksNext(string today, int year, int month, string on) =>
        Next(5, today).Should().Be((year, month, Day(on)));

    [Fact]
    public void AMonthLockedEarly_IsSkipped() {
        Next(5, "2026-11-02", (2026, 10)).Should().Be((2026, 11, Day("2026-12-05")));
        Next(5, "2026-11-02", (2026, 10), (2026, 11)).Should().BeNull();
    }

    private static IReadOnlyList<DateOnly> Missing(
        int year, int month, string today, DateOnly? countFrom = null, string[]? logged = null, string[]? daysOff = null
    ) => NextMonthLock.MissingDays(
        year, month, Day(today), countFrom ?? Always, WorkSchedule.BuiltInDefault(),
        (logged ?? []).Select(Day).ToHashSet(), (daysOff ?? []).Select(Day).ToHashSet());

    [Fact]
    public void WorkdaysWithNothingLogged_AreMissing_WeekendsAndHolidaysArent() {
        // October 2026: Thursday the 1st; Monday the 5th.
        Missing(2026, 10, "2026-10-08", logged: ["2026-10-01", "2026-10-06"], daysOff: ["2026-10-02"])
            .Should().Equal(Day("2026-10-05"), Day("2026-10-07"));
    }

    [Fact]
    public void TodayAndLater_ArentMissingYet() => Missing(2026, 10, "2026-10-01").Should().BeEmpty();

    [Fact]
    public void OnceTheMonthIsOver_AllOfItCounts_AndNothingAfterIt() {
        var missing = Missing(2026, 10, "2026-11-04");
        missing.Should().HaveCount(22);
        missing[^1].Should().Be(Day("2026-10-30"));
    }

    [Fact]
    public void DaysBeforeSomeoneStarted_ArentMissing() =>
        Missing(2026, 10, "2026-11-02", countFrom: Day("2026-10-29")).Should().Equal(Day("2026-10-29"), Day("2026-10-30"));
}
