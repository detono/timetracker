using TimeTracker.Domain.Exceptions;

namespace TimeTracker.Domain.Entities;

/// <summary>The hours someone works on one weekday. A weekday without one is a day off.</summary>
public record WorkScheduleDay {
    public DayOfWeek DayOfWeek { get; private init; }
    public TimeOnly StartTime { get; private init; }
    public TimeOnly EndTime { get; private init; }
    public int BreakMinutes { get; private init; }

    /// <summary>
    /// When the break starts, if known. Then a half day ends or starts at the break instead of
    /// at the middle of the working time.
    /// </summary>
    public TimeOnly? BreakStartTime { get; private init; }

    /// <summary>When the break ends, if its start is known.</summary>
    public TimeOnly? BreakEndTime => BreakStartTime?.AddMinutes(BreakMinutes);

    private WorkScheduleDay() {
        // EF Core
    }

    public WorkScheduleDay(
        DayOfWeek dayOfWeek, TimeOnly startTime, TimeOnly endTime, int breakMinutes, TimeOnly? breakStartTime = null
    ) {
        if (endTime <= startTime) {
            throw new DomainException($"{dayOfWeek}: end time must be after start time.");
        }

        if (breakMinutes < 0 || breakMinutes >= (endTime - startTime).TotalMinutes) {
            throw new DomainException($"{dayOfWeek}: the break must be shorter than the working day.");
        }

        if (breakStartTime is { } breakStart) {
            if (breakMinutes == 0) {
                throw new DomainException($"{dayOfWeek}: a break start needs a break.");
            }

            // Compare as spans: TimeOnly.AddMinutes wraps around midnight.
            if (breakStart <= startTime || breakStart.ToTimeSpan() + TimeSpan.FromMinutes(breakMinutes) >= endTime.ToTimeSpan()) {
                throw new DomainException($"{dayOfWeek}: the break must fall within the working day.");
            }
        }

        DayOfWeek = dayOfWeek;
        StartTime = startTime;
        EndTime = endTime;
        BreakMinutes = breakMinutes;
        BreakStartTime = breakStartTime;
    }

    /// <summary>Net working time, excluding the break.</summary>
    public TimeSpan Duration => (EndTime - StartTime) - TimeSpan.FromMinutes(BreakMinutes);
}
