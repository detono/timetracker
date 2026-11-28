import { describe, expect, it } from "vitest";
import { proposeTimes } from "../proposeTimes";

// A 9-to-5 workday with half an hour of break.
const day = { startTime: "09:00", endTime: "17:00", breakMinutes: 30 };
const logged = (startTime: string, endTime: string, breakMinutes = 0) =>
  ({ startTime: `${startTime}:00`, endTime: `${endTime}:00`, breakMinutes });

describe("proposeTimes", () => {
  it("proposes the whole workday when nothing is logged yet", () => {
    expect(proposeTimes(day, [])).toEqual({ startTime: "09:00", endTime: "17:00", breakMinutes: 30 });
  });

  it("starts where the hours logged so far end", () => {
    expect(proposeTimes(day, [logged("09:00", "10:00")])).toEqual({ startTime: "10:00", endTime: "17:00", breakMinutes: 30 });
  });

  it("fills the first gap before anything later in the day", () => {
    expect(proposeTimes(day, [logged("13:00", "14:00"), logged("09:00", "10:00")]))
      .toEqual({ startTime: "10:00", endTime: "13:00", breakMinutes: 30 });
  });

  it("skips entries that touch or overlap each other", () => {
    expect(proposeTimes(day, [logged("09:00", "11:00"), logged("10:30", "12:00"), logged("12:00", "13:00")]))
      .toEqual({ startTime: "13:00", endTime: "17:00", breakMinutes: 30 });
  });

  it("leaves out hours logged before the workday starts", () => {
    expect(proposeTimes(day, [logged("07:00", "08:00")])).toEqual({ startTime: "09:00", endTime: "17:00", breakMinutes: 30 });
    expect(proposeTimes(day, [logged("08:00", "10:00")])).toEqual({ startTime: "10:00", endTime: "17:00", breakMinutes: 30 });
  });

  it("gives the break only once a day", () => {
    expect(proposeTimes(day, [logged("09:00", "13:00", 30)])).toEqual({ startTime: "13:00", endTime: "17:00", breakMinutes: 0 });
  });

  it("leaves the break out of a gap too short for it and an hour of work", () => {
    expect(proposeTimes(day, [logged("09:00", "16:00")])).toEqual({ startTime: "16:00", endTime: "17:00", breakMinutes: 0 });
  });

  it("proposes an hour after the last entry once the workday is full", () => {
    expect(proposeTimes(day, [logged("09:00", "17:00", 30)])).toEqual({ startTime: "17:00", endTime: "18:00", breakMinutes: 0 });
    expect(proposeTimes(day, [logged("09:00", "17:00"), logged("17:00", "19:30")]))
      .toEqual({ startTime: "19:30", endTime: "20:30", breakMinutes: 0 });
  });

  it("stays within the day late at night", () => {
    expect(proposeTimes(day, [logged("09:00", "23:30")])).toEqual({ startTime: "23:30", endTime: "23:59", breakMinutes: 0 });
  });
});
