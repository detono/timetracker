import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../i18n";
import { PlanBoard } from "../PlanBoard";
import { usePublicHolidays } from "../../utils/publicHolidays";
import type { TimeEntry, WorkSchedule } from "../../types";

vi.mock("../../api/companyApi", () => ({
  getPublicHolidays: vi.fn(async (year: number) =>
    year === 2026
      ? [
          { id: "1", date: "2026-11-11", name: "Wapenstilstand" },
          { id: "2", date: "2026-12-25", name: "Kerstmis" }
        ]
      : [{ id: "3", date: "2027-01-01", name: "Nieuwjaar" }]
  )
}));

const week = ["2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15"];

const entry: TimeEntry = {
  id: "e1",
  userId: "u1",
  userFullName: "Jonathan Peeters",
  hourTypeId: "h1",
  projectId: null,
  localizedHourTypeNames: { en: "Work" },
  hourTypeColor: "#932e4a",
  workDate: "2026-11-09",
  startTime: "09:00:00",
  endTime: "17:00:00",
  breakMinutes: 30,
  durationHours: 7.5,
  notes: null,
  projectName: null,
  location: null,
  latitude: null,
  longitude: null,
  activityId: null,
  activityName: null
};

describe("PlanBoard holidays", () => {
  it("names the holiday in its day and shades that column", () => {
    const { container } = render(
      <PlanBoard days={week} entries={[entry]} holidays={{ "2026-11-11": "Wapenstilstand" }} />
    );
    expect(screen.getByText("Wapenstilstand")).toBeInTheDocument();
    expect(container.querySelectorAll(".planboard__cell--holiday")).toHaveLength(1);
  });

  it("still shows the week when it has a holiday but no hours yet", () => {
    render(<PlanBoard days={week} entries={[]} holidays={{ "2026-11-11": "Wapenstilstand" }} />);
    expect(screen.getByText("Wapenstilstand")).toBeInTheDocument();
    expect(screen.getByText("No hours logged for this period yet.")).toBeInTheDocument();
  });

  it("shows only the empty message for a week without hours or holidays", () => {
    const { container } = render(<PlanBoard days={week} entries={[]} />);
    expect(screen.getByText("No hours logged for this period yet.")).toBeInTheDocument();
    expect(container.querySelector(".planboard")).toBeNull();
  });
});

function HolidayList({ from, to }: { from: string; to: string }) {
  const holidays = usePublicHolidays(from, to);
  return <p>{Object.values(holidays).join(", ")}</p>;
}

describe("usePublicHolidays", () => {
  it("keeps only the days in view", async () => {
    render(<HolidayList from="2026-11-09" to="2026-11-15" />);
    await waitFor(() => expect(screen.getByText("Wapenstilstand")).toBeInTheDocument());
  });

  it("loads both years for a week around New Year", async () => {
    render(<HolidayList from="2026-12-28" to="2027-01-03" />);
    await waitFor(() => expect(screen.getByText("Nieuwjaar")).toBeInTheDocument());
  });
});

const schedule: WorkSchedule = {
  userId: "u1",
  source: "Company",
  weeklyHours: 37.5,
  days: (["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] as const).map((dayOfWeek) => ({
    dayOfWeek,
    startTime: "09:00:00",
    endTime: "17:00:00",
    breakMinutes: 30
  }))
};

describe("PlanBoard rows", () => {
  it("shows initials and the week's hours against the schedule", () => {
    render(<PlanBoard days={week} entries={[entry]} schedules={{ u1: schedule }} holidays={{}} />);
    expect(screen.getByText("JP")).toBeInTheDocument();
    expect(screen.getByText("7h 30m / 37h 30m")).toBeInTheDocument();
  });

  it("shows only the worked hours for someone without a schedule", () => {
    const { container } = render(<PlanBoard days={week} entries={[entry]} />);
    expect(container.querySelector(".planboard__week")).toHaveTextContent(/^7h 30m$/);
    expect(container.querySelector(".planboard__progress")).toBeNull();
    expect(container.querySelector(".planboard__diff")).toBeNull();
  });

  it("shows how far a day is from the schedule", () => {
    const short = { ...entry, endTime: "15:30:00", durationHours: 6 };
    render(<PlanBoard days={week} entries={[short]} schedules={{ u1: schedule }} />);
    expect(screen.getByText("−1h 30m")).toBeInTheDocument();
  });

  it("hides weekend days nobody is scheduled on and nobody worked", () => {
    render(<PlanBoard days={week} entries={[entry]} schedules={{ u1: schedule }} />);
    expect(screen.getByText("Fri 13 Nov")).toBeInTheDocument();
    expect(screen.queryByText("Sat 14 Nov")).toBeNull();
    expect(screen.queryByText("Sun 15 Nov")).toBeNull();
  });

  it("hides the weekend without schedules too, unless someone worked then", () => {
    const saturday = { ...entry, id: "e2", workDate: "2026-11-14" };
    render(<PlanBoard days={week} entries={[entry, saturday]} />);
    expect(screen.getByText("Sat 14 Nov")).toBeInTheDocument();
    expect(screen.queryByText("Sun 15 Nov")).toBeNull();
  });

  it("keeps a weekend day someone is scheduled on", () => {
    const withSaturday: WorkSchedule = {
      ...schedule,
      days: [...schedule.days, { dayOfWeek: "Saturday", startTime: "09:00:00", endTime: "12:00:00", breakMinutes: 0 }]
    };
    render(<PlanBoard days={week} entries={[entry]} schedules={{ u1: withSaturday }} />);
    expect(screen.getByText("Sat 14 Nov")).toBeInTheDocument();
    expect(screen.queryByText("Sun 15 Nov")).toBeNull();
  });

  it("hatches the part of an entry outside the schedule", () => {
    const late = { ...entry, startTime: "09:00:00", endTime: "19:00:00", durationHours: 9.5 };
    const { container } = render(<PlanBoard days={week} entries={[late]} schedules={{ u1: schedule }} />);
    expect(container.querySelectorAll(".planboard__seg")).toHaveLength(2);
    expect(container.querySelectorAll(".planboard__seg--outside")).toHaveLength(1);
  });

  it("draws a run of leave days as one bar", () => {
    const leave = ["2026-11-09", "2026-11-10", "2026-11-11"].map((workDate, i) => ({
      ...entry,
      id: `l${i}`,
      workDate,
      hourTypeId: "leave",
      localizedHourTypeNames: { en: "Holiday leave" }
    }));
    const { container } = render(
      <PlanBoard days={week} entries={leave} leaveHourTypeIds={new Set(["leave"])} />
    );
    expect(container.querySelectorAll(".planboard__span")).toHaveLength(1);
    expect(screen.getByText(/Holiday leave · Mon 9 Nov – Wed 11 Nov/)).toBeInTheDocument();
  });
});

describe("PlanBoard people without hours", () => {
  const people = { u1: "Jonathan Peeters", u2: "Amina Claes" };
  const schedules = { u1: schedule, u2: { ...schedule, userId: "u2" } };
  const amina = (day: string) => screen.queryByRole("img", { name: `Amina Claes, ${day}, Schedule 09:00–17:00` });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-10T12:00:00"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("gives them a row between the others, by name", () => {
    const { container } = render(<PlanBoard days={week} entries={[entry]} people={people} schedules={schedules} />);
    const names = Array.from(container.querySelectorAll(".planboard__name")).map((n) => n.textContent);
    expect(names).toEqual(["Amina Claes", "Jonathan Peeters"]);
  });

  it("shows their schedule today and later, not on days that are over", () => {
    render(<PlanBoard days={week} entries={[entry]} people={people} schedules={schedules} />);
    expect(amina("Mon 9 Nov")).toBeNull();
    expect(amina("Tue 10 Nov")).toBeInTheDocument();
    expect(amina("Fri 13 Nov")).toBeInTheDocument();
  });

  it("shows no schedule on a holiday", () => {
    render(
      <PlanBoard days={week} entries={[]} people={people} schedules={schedules} holidays={{ "2026-11-11": "Wapenstilstand" }} />
    );
    expect(amina("Wed 11 Nov")).toBeNull();
    expect(amina("Thu 12 Nov")).toBeInTheDocument();
  });

  it("shows the board when nobody has logged anything yet", () => {
    render(<PlanBoard days={week} entries={[]} people={people} schedules={schedules} />);
    expect(screen.getByText("Amina Claes")).toBeInTheDocument();
    expect(screen.queryByText("No hours logged for this period yet.")).toBeNull();
  });

  it("leaves them out of a week that is over: they may not have worked here yet", () => {
    vi.setSystemTime(new Date("2026-11-16T12:00:00"));
    render(<PlanBoard days={week} entries={[entry]} people={people} schedules={schedules} />);
    expect(screen.getByText("Jonathan Peeters")).toBeInTheDocument();
    expect(screen.queryByText("Amina Claes")).toBeNull();
  });

  it("still counts the week on its last day", () => {
    vi.setSystemTime(new Date("2026-11-15T12:00:00"));
    render(<PlanBoard days={week} entries={[]} people={people} schedules={schedules} />);
    expect(screen.getByText("Amina Claes")).toBeInTheDocument();
  });

  it("leaves out people without a schedule", () => {
    render(<PlanBoard days={week} entries={[entry]} people={people} schedules={{ u1: schedule }} />);
    expect(screen.queryByText("Amina Claes")).toBeNull();
  });
});

describe("PlanBoard editing", () => {
  it("opens the only entry of a day straight away", () => {
    const onEdit = vi.fn();
    render(<PlanBoard days={week} entries={[entry]} onEdit={onEdit} />);
    fireEvent.click(screen.getByRole("button", { name: /Jonathan Peeters, Mon 9 Nov/ }));
    expect(onEdit).toHaveBeenCalledWith(entry);
  });

  it("lists a day's entries first when there are several, then opens the one picked", () => {
    const onEdit = vi.fn();
    const support = { ...entry, id: "e2", startTime: "13:00:00", endTime: "17:00:00", localizedHourTypeNames: { en: "Support" } };
    const dev = { ...entry, id: "e1", startTime: "09:00:00", endTime: "12:00:00", localizedHourTypeNames: { en: "Development" } };
    render(<PlanBoard days={week} entries={[support, dev]} onEdit={onEdit} />);

    fireEvent.click(screen.getByRole("button", { name: /Jonathan Peeters, Mon 9 Nov/ }));
    expect(onEdit).not.toHaveBeenCalled();
    const list = screen.getByRole("dialog");
    expect(list).toHaveTextContent(/Development.*09:00–12:00.*Support.*13:00–17:00/);

    fireEvent.click(screen.getByRole("button", { name: /Support/ }));
    expect(onEdit).toHaveBeenCalledWith(support);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes the list with Escape", () => {
    const second = { ...entry, id: "e2", startTime: "13:00:00" };
    render(<PlanBoard days={week} entries={[entry, second]} onEdit={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /Jonathan Peeters, Mon 9 Nov/ }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows a locked entry without letting it be edited", () => {
    const onEdit = vi.fn();
    render(<PlanBoard days={week} entries={[entry]} onEdit={onEdit} isLocked={() => true} />);
    fireEvent.click(screen.getByRole("button", { name: /Jonathan Peeters, Mon 9 Nov/ }));
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toHaveTextContent("09:00–17:00");
  });
});
