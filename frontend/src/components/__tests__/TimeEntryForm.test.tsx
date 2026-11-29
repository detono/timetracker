import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../i18n";
import { TimeEntryForm } from "../TimeEntryForm";
import type { HourType, WorkSchedule } from "../../types";
import { scheduledTimes } from "../../utils/workSchedule";
import { localToday } from "../../utils/hoursOverview";

const work = {
  id: "h1", localizedNames: { en: "Work" }, colorHex: "#932e4a", isActive: true, isDefault: true,
  isLeave: false, deductsFromLeaveBalance: false
} as HourType;

function renderForm(lockedMonths?: Set<string>) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  render(<TimeEntryForm hourTypes={[work]} projects={[]} onSubmit={onSubmit} lockedMonths={lockedMonths} />);
  return onSubmit;
}

const dateField = () => document.querySelector<HTMLInputElement>('input[type="date"]')!;
const submit = () => screen.getByRole("button", { name: "Log hours" });

describe("TimeEntryForm", () => {
  it("logs hours with the default hour type", async () => {
    const onSubmit = renderForm();
    fireEvent.change(dateField(), { target: { value: "2026-10-05" } });
    fireEvent.click(submit());

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      hourTypeId: "h1", workDate: "2026-10-05", startTime: "09:00", endTime: "17:00"
    });
  });

  it("won't log hours in a locked month and says why", () => {
    const onSubmit = renderForm(new Set(["2026-09"]));
    fireEvent.change(dateField(), { target: { value: "2026-09-15" } });

    expect(screen.getByText(/This month is locked/)).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    fireEvent.click(submit());
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(dateField(), { target: { value: "2026-10-01" } });
    expect(screen.queryByText(/This month is locked/)).toBeNull();
    expect(submit()).toBeEnabled();
  });

  describe("activities", () => {
    const activities = [{ id: "a1", name: "Sales", isActive: true }, { id: "a2", name: "Support", isActive: true }];

    it("has no activity field when the company has no activities", () => {
      renderForm();
      expect(screen.queryByLabelText("Activity")).not.toBeInTheDocument();
    });

    it("logs hours on the chosen activity, or none", async () => {
      const onSubmit = vi.fn().mockResolvedValue(undefined);
      render(<TimeEntryForm hourTypes={[work]} projects={[]} activities={activities} onSubmit={onSubmit} />);

      const field = screen.getByLabelText("Activity");
      expect(field).toHaveValue("");
      fireEvent.change(field, { target: { value: "a2" } });
      fireEvent.click(submit());

      await waitFor(() => expect(onSubmit).toHaveBeenCalled());
      expect(onSubmit.mock.calls[0][0]).toMatchObject({ activityId: "a2" });
    });

    it("keeps an entry's activity that was archived since", () => {
      const initial = {
        id: "e1", userId: "u1", userFullName: "", hourTypeId: "h1", projectId: null, localizedHourTypeNames: {},
        hourTypeColor: "", workDate: "2026-10-05", startTime: "09:00:00", endTime: "12:00:00", breakMinutes: 0,
        durationHours: 3, notes: null, projectName: null, location: null, latitude: null, longitude: null,
        activityId: "old", activityName: "Old work"
      };
      render(<TimeEntryForm initial={initial} hourTypes={[work]} projects={[]} activities={[]} onSubmit={vi.fn()} />);

      expect(screen.getByLabelText("Activity")).toHaveValue("old");
      expect(screen.getByRole("option", { name: "Old work" })).toBeInTheDocument();
    });
  });

  describe("copying an entry", () => {
    const source = {
      id: "e1", userId: "u1", userFullName: "", hourTypeId: "h1", projectId: "p1", projectName: "Website",
      localizedHourTypeNames: {}, hourTypeColor: "", workDate: "2026-10-05", startTime: "13:00:00", endTime: "16:30:00",
      breakMinutes: 15, durationHours: 3.25, notes: "Client call", location: "Gent", latitude: 51.05, longitude: 3.72,
      activityId: "a1", activityName: "Sales"
    };
    const project = { id: "p1", name: "Website" } as Parameters<typeof TimeEntryForm>[0]["projects"][number];
    const sales = { id: "a1", name: "Sales", isActive: true };

    it("logs a new entry like it, today, with the same times", async () => {
      const onSubmit = vi.fn().mockResolvedValue(undefined);
      render(<TimeEntryForm copyOf={source} hourTypes={[work]} projects={[project]} activities={[sales]} onSubmit={onSubmit} />);

      expect(dateField().value).toBe(localToday());
      expect(screen.getByRole("button", { name: "Log hours" })).toBeInTheDocument();
      fireEvent.click(submit());

      await waitFor(() => expect(onSubmit).toHaveBeenCalled());
      expect(onSubmit.mock.calls[0][0]).toEqual({
        hourTypeId: "h1", projectId: "p1", activityId: "a1", workDate: localToday(), startTime: "13:00", endTime: "16:30",
        breakMinutes: 15, notes: "Client call", location: "Gent", latitude: 51.05, longitude: 3.72
      });
    });

    it("keeps the copied times when you pick another date", () => {
      const schedule: WorkSchedule = { userId: "u1", source: "Company", weeklyHours: 8,
        days: [{ dayOfWeek: "Thursday", startTime: "08:30:00", endTime: "16:30:00", breakMinutes: 30 }] };
      render(<TimeEntryForm copyOf={source} hourTypes={[work]} projects={[project]} activities={[sales]} onSubmit={vi.fn()} schedule={schedule} />);

      fireEvent.change(dateField(), { target: { value: "2026-10-29" } });
      expect(document.querySelectorAll<HTMLInputElement>('input[type="time"]')[0].value).toBe("13:00");
    });

    it("leaves out a project or activity you can't log on anymore", async () => {
      const onSubmit = vi.fn().mockResolvedValue(undefined);
      render(<TimeEntryForm copyOf={source} hourTypes={[work]} projects={[]} activities={[{ id: "a2", name: "Support", isActive: true }]} onSubmit={onSubmit} />);

      expect(screen.getByLabelText("Project")).toHaveValue("");
      expect(screen.getByLabelText("Activity")).toHaveValue("");
      expect(screen.queryByRole("option", { name: "Website" })).not.toBeInTheDocument();
    });
  });

  it("shows the server's message when saving fails", async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error("boom"));
    render(<TimeEntryForm hourTypes={[work]} projects={[]} onSubmit={onSubmit} />);
    fireEvent.click(submit());
    expect(await screen.findByText("Something went wrong. Please try again.")).toBeInTheDocument();
  });

  describe("with a work schedule", () => {
    // Thursday 08:30-17:30 with 45 minutes break, Friday 08:30-15:30; nothing at the weekend.
    const schedule: WorkSchedule = {
      userId: "u1",
      source: "Company",
      weeklyHours: 14.75,
      days: [
        { dayOfWeek: "Thursday", startTime: "08:30:00", endTime: "17:30:00", breakMinutes: 45 },
        { dayOfWeek: "Friday", startTime: "08:30:00", endTime: "15:30:00", breakMinutes: 30 }
      ]
    };
    const field = (type: string, index = 0) => document.querySelectorAll<HTMLInputElement>(`input[type="${type}"]`)[index];

    function renderWithSchedule() {
      const onSubmit = vi.fn().mockResolvedValue(undefined);
      render(<TimeEntryForm hourTypes={[work]} projects={[]} onSubmit={onSubmit} schedule={schedule} />);
      return onSubmit;
    }

    it("proposes the scheduled hours of the chosen day", () => {
      renderWithSchedule();
      fireEvent.change(dateField(), { target: { value: "2026-10-29" } });
      expect(field("time", 0).value).toBe("08:30");
      expect(field("time", 1).value).toBe("17:30");
      expect(field("number").value).toBe("45");

      fireEvent.change(dateField(), { target: { value: "2026-10-30" } });
      expect(field("time", 1).value).toBe("15:30");
      expect(field("number").value).toBe("30");
    });

    it("keeps times you changed yourself when the date changes", () => {
      renderWithSchedule();
      fireEvent.change(dateField(), { target: { value: "2026-10-29" } });
      fireEvent.change(field("time", 1), { target: { value: "19:00" } });
      fireEvent.change(dateField(), { target: { value: "2026-10-30" } });
      expect(field("time", 1).value).toBe("19:00");
    });

    it("starts a new entry where that day's hours end, and follows the date", () => {
      // 08:30-09:30 on Thursday the 29th; nothing on Friday.
      const logged = [{ workDate: "2026-10-29", startTime: "08:30:00", endTime: "09:30:00", breakMinutes: 0 }];
      render(<TimeEntryForm hourTypes={[work]} projects={[]} onSubmit={vi.fn()} schedule={schedule} loggedEntries={logged} />);

      fireEvent.change(dateField(), { target: { value: "2026-10-29" } });
      expect(field("time", 0).value).toBe("09:30");
      expect(field("time", 1).value).toBe("17:30");
      expect(field("number").value).toBe("45");

      fireEvent.change(dateField(), { target: { value: "2026-10-30" } });
      expect(field("time", 0).value).toBe("08:30");
      expect(field("time", 1).value).toBe("15:30");
    });

    it("also on a day off, after what's logged that day", () => {
      const logged = [{ workDate: "2026-10-31", startTime: "09:00:00", endTime: "11:00:00", breakMinutes: 0 }];
      render(<TimeEntryForm hourTypes={[work]} projects={[]} onSubmit={vi.fn()} schedule={schedule} loggedEntries={logged} />);

      fireEvent.change(dateField(), { target: { value: "2026-10-31" } });
      expect(field("time", 0).value).toBe("11:00");
      expect(field("time", 1).value).toBe("17:00");
    });

    it("keeps an existing entry's own times", () => {
      const entry = {
        id: "e1", hourTypeId: "h1", projectId: null, workDate: "2026-10-29", startTime: "10:00:00",
        endTime: "12:00:00", breakMinutes: 0, notes: null, location: null, latitude: null, longitude: null
      } as unknown as Parameters<typeof TimeEntryForm>[0]["initial"];
      render(<TimeEntryForm hourTypes={[work]} projects={[]} onSubmit={vi.fn()} schedule={schedule} initial={entry} />);
      fireEvent.change(dateField(), { target: { value: "2026-10-30" } });
      expect(field("time", 0).value).toBe("10:00");
      expect(field("time", 1).value).toBe("12:00");
    });
  });
});

describe("scheduledTimes", () => {
  const schedule = {
    userId: null, source: "Company", weeklyHours: 8,
    days: [{ dayOfWeek: "Monday", startTime: "08:00:00", endTime: "16:00:00", breakMinutes: 30 }]
  } as WorkSchedule;

  it("gives the day's hours, or nothing on a day off or without a schedule", () => {
    expect(scheduledTimes(schedule, "2026-10-26")).toEqual({ startTime: "08:00", endTime: "16:00", breakMinutes: 30 });
    expect(scheduledTimes(schedule, "2026-10-31")).toBeNull();
    expect(scheduledTimes(null, "2026-10-26")).toBeNull();
    expect(scheduledTimes(schedule, "")).toBeNull();
  });
});
