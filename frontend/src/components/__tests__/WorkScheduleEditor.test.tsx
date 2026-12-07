import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../i18n";
import { WorkScheduleEditor } from "../WorkScheduleEditor";
import { getWorkSchedule, updateWorkSchedule } from "../../api/leaveApi";
import type { WorkSchedule } from "../../types";

vi.mock("../../api/leaveApi", () => ({
  getWorkSchedule: vi.fn(),
  updateWorkSchedule: vi.fn(),
  resetWorkSchedule: vi.fn()
}));

const schedule: WorkSchedule = {
  userId: null,
  source: "Company",
  days: [
    { dayOfWeek: "Monday", startTime: "08:30:00", endTime: "17:30:00", breakMinutes: 45, breakStartTime: "12:15:00" },
    { dayOfWeek: "Tuesday", startTime: "09:00:00", endTime: "17:00:00", breakMinutes: 30, breakStartTime: null }
  ],
  weeklyHours: 15.75
};

describe("WorkScheduleEditor", () => {
  beforeEach(() => {
    vi.mocked(getWorkSchedule).mockResolvedValue(schedule);
    vi.mocked(updateWorkSchedule).mockResolvedValue(schedule);
  });

  it("shows when the break starts, and leaves it empty when unknown", async () => {
    render(<WorkScheduleEditor userId={null} />);

    expect(await screen.findByLabelText("Monday Break starts")).toHaveValue("12:15");
    expect(screen.getByLabelText("Tuesday Break starts")).toHaveValue("");
  });

  it("saves the break start, or null when left empty", async () => {
    render(<WorkScheduleEditor userId={null} />);

    fireEvent.change(await screen.findByLabelText("Monday Break starts"), { target: { value: "12:30" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(updateWorkSchedule).toHaveBeenCalled());
    const days = vi.mocked(updateWorkSchedule).mock.calls[0][1];
    expect(days).toEqual([
      { dayOfWeek: "Monday", startTime: "08:30", endTime: "17:30", breakMinutes: 45, breakStartTime: "12:30" },
      { dayOfWeek: "Tuesday", startTime: "09:00", endTime: "17:00", breakMinutes: 30, breakStartTime: null }
    ]);
  });
});
