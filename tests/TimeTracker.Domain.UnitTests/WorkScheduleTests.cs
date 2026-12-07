using FluentAssertions;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Exceptions;
using Xunit;

namespace TimeTracker.Domain.UnitTests;

public class WorkScheduleTests {
    private static WorkScheduleDay Day(DayOfWeek day, int startHour, int endHour, int breakMinutes = 0) =>
        new(day, new TimeOnly(startHour, 0), new TimeOnly(endHour, 0), breakMinutes);

    [Fact]
    public void Default_IsMondayToFridayAt7AndAHalfHours() {
        var schedule = WorkSchedule.BuiltInDefault();

        schedule.Days.Select(d => d.DayOfWeek).Should().Equal(
            DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday, DayOfWeek.Friday);
        schedule.WeeklyDuration.Should().Be(TimeSpan.FromHours(37.5));
    }

    [Fact]
    public void WorkingDaysBetween_SkipsDaysOff() {
        // Works Monday and Wednesday only.
        var schedule = WorkSchedule.Create(Guid.NewGuid(), new[] {
            Day(DayOfWeek.Wednesday, 9, 13), Day(DayOfWeek.Monday, 8, 17, 60)
        });

        // Monday 2 Nov 2026 to Sunday 8 Nov 2026.
        var days = schedule.WorkingDaysBetween(new DateOnly(2026, 11, 2), new DateOnly(2026, 11, 8));

        days.Select(d => d.Date).Should().Equal(new DateOnly(2026, 11, 2), new DateOnly(2026, 11, 4));
        days.Sum(d => d.Hours.Duration.TotalHours).Should().Be(12);
        schedule.Days[0].DayOfWeek.Should().Be(DayOfWeek.Monday, "days are kept in Monday-first order");
    }

    [Fact]
    public void CompanyDefault_HasNoUserAndPersonalOneRequiresAUser() {
        var friday = new WorkScheduleDay(DayOfWeek.Friday, new TimeOnly(8, 30), new TimeOnly(15, 30), 30);

        var company = WorkSchedule.CreateCompanyDefault(new[] { friday });
        company.IsCompanyDefault.Should().BeTrue();
        company.UserId.Should().BeNull();

        WorkSchedule.Create(Guid.NewGuid(), new[] { friday }).IsCompanyDefault.Should().BeFalse();
        var act = () => WorkSchedule.Create(Guid.Empty, new[] { friday });
        act.Should().Throw<DomainException>();
    }

    [Fact]
    public void SetDays_WithDuplicateWeekday_Throws() {
        var act = () => WorkSchedule.Create(Guid.NewGuid(), new[] {
            Day(DayOfWeek.Monday, 9, 12), Day(DayOfWeek.Monday, 13, 17)
        });

        act.Should().Throw<DomainException>();
    }

    [Theory]
    [InlineData(17, 9, 0)] // ends before it starts
    [InlineData(9, 10, 60)] // break as long as the day
    public void Day_WithInvalidHours_Throws(int start, int end, int breakMinutes) {
        var act = () => Day(DayOfWeek.Monday, start, end, breakMinutes);

        act.Should().Throw<DomainException>();
    }

    [Fact]
    public void Day_WithBreakStart_KnowsWhenTheBreakEnds() {
        var day = new WorkScheduleDay(DayOfWeek.Monday, new TimeOnly(8, 30), new TimeOnly(17, 30), 45, new TimeOnly(12, 15));

        day.BreakStartTime.Should().Be(new TimeOnly(12, 15));
        day.BreakEndTime.Should().Be(new TimeOnly(13, 0));
        day.Duration.Should().Be(TimeSpan.FromHours(8.25));
    }

    [Fact]
    public void Day_WithoutBreakStart_HasNoBreakTimes() {
        var day = Day(DayOfWeek.Monday, 9, 17, 30);

        day.BreakStartTime.Should().BeNull();
        day.BreakEndTime.Should().BeNull();
    }

    [Theory]
    [InlineData(8, 30, 45)] // the break starts when the day starts
    [InlineData(17, 0, 45)] // the break runs past the end of the day
    [InlineData(7, 0, 45)] // the break starts before the day
    [InlineData(12, 0, 0)] // a break time without a break
    public void Day_WithBreakStartOutsideTheDay_Throws(int breakHour, int breakMinute, int breakMinutes) {
        var act = () => new WorkScheduleDay(DayOfWeek.Monday, new TimeOnly(8, 30), new TimeOnly(17, 30), breakMinutes,
            new TimeOnly(breakHour, breakMinute));

        act.Should().Throw<DomainException>();
    }

    [Fact]
    public void WorkingDaysBetween_SkipsHolidays() {
        var schedule = WorkSchedule.BuiltInDefault();
        var armistice = new DateOnly(2026, 11, 11); // a Wednesday

        var days = schedule.WorkingDaysBetween(new DateOnly(2026, 11, 9), new DateOnly(2026, 11, 13), new HashSet<DateOnly> { armistice });

        days.Should().HaveCount(4);
        days.Select(d => d.Date).Should().NotContain(armistice);
    }
}
