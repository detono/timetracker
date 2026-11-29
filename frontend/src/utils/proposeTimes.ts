import type { ScheduledTimes } from "./workSchedule";

/** The times of an entry already logged that day ("HH:mm" or "HH:mm:ss"). */
export interface LoggedTimes {
  startTime: string;
  endTime: string;
  breakMinutes: number;
}

const LAST_MINUTE = 23 * 60 + 59;
/** A gap only gets the day's break when an hour of work is left besides it. */
const MIN_WORK_BESIDES_BREAK = 60;

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const clock = (total: number) =>
  `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

/**
 * The times to propose for a new entry: the first free gap in the workday, after what's
 * already logged that day. With nothing logged that's the whole workday. Once the workday is
 * full, an hour after the last entry. The day's break goes into the gap only when no entry
 * that day has one yet, and the gap leaves an hour of work besides it.
 */
export function proposeTimes(workday: ScheduledTimes, logged: LoggedTimes[]): ScheduledTimes {
  const dayStart = minutes(workday.startTime);
  const dayEnd = minutes(workday.endTime);
  const busy = logged
    .map((e) => ({ start: minutes(e.startTime), end: minutes(e.endTime) }))
    .sort((a, b) => a.start - b.start);

  // Walk past everything logged, from the start of the workday, until a gap opens up.
  let free = dayStart;
  for (const entry of busy) {
    if (entry.start > free && free < dayEnd) break;
    free = Math.max(free, entry.end);
  }

  if (free < dayEnd) {
    const nextStart = busy.find((e) => e.start >= free)?.start ?? dayEnd;
    const end = Math.min(nextStart, dayEnd);
    const breakTaken = logged.some((e) => e.breakMinutes > 0);
    const roomForBreak = end - free >= workday.breakMinutes + MIN_WORK_BESIDES_BREAK;
    return {
      startTime: clock(free),
      endTime: clock(end),
      breakMinutes: !breakTaken && roomForBreak ? workday.breakMinutes : 0
    };
  }

  // The workday is full: an hour after the last entry, within the day.
  const start = Math.min(free, LAST_MINUTE - 1);
  return { startTime: clock(start), endTime: clock(Math.min(start + 60, LAST_MINUTE)), breakMinutes: 0 };
}
