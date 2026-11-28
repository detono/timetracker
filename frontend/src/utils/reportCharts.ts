import { getISOWeek, parseISO } from "date-fns";
import type { HoursBalanceLine, HoursBreakdownCell, HoursReportLine, ProjectHoursLine, ReportGrouping } from "../types";
import { dateLocale } from "./dateRange";

/** Everyone's hours in one period; `expected` is null when the schedule isn't known (a project filter). */
export interface PeriodTotal {
  start: string;
  end: string;
  worked: number;
  expected: number | null;
}

/**
 * Worked vs. scheduled per period, everyone together. The balance has both; without it (a
 * project filter leaves it out) the logged hours are all there is.
 */
export function periodTotals(lines: HoursReportLine[], balance: HoursBalanceLine[]): PeriodTotal[] {
  const byStart = new Map<string, PeriodTotal>();

  if (balance.length > 0) {
    for (const line of balance) {
      const total = byStart.get(line.periodStart) ?? { start: line.periodStart, end: line.periodEnd, worked: 0, expected: 0 };
      total.worked += line.workedHours;
      total.expected = (total.expected ?? 0) + line.expectedHours;
      byStart.set(line.periodStart, total);
    }
  } else {
    for (const line of lines) {
      const total = byStart.get(line.periodStart) ?? { start: line.periodStart, end: line.periodEnd, worked: 0, expected: null };
      total.worked += line.totalHours;
      byStart.set(line.periodStart, total);
    }
  }

  return [...byStart.values()].sort((a, b) => a.start.localeCompare(b.start));
}

export interface HourTypeTotal {
  id: string;
  name: string;
  color: string;
  hours: number;
}

/** Hours per hour type over everyone and every period, biggest first. */
export function hourTypeTotals(lines: HoursReportLine[]): HourTypeTotal[] {
  const byType = new Map<string, HourTypeTotal>();
  for (const line of lines) {
    const total = byType.get(line.hourTypeId) ?? { id: line.hourTypeId, name: line.hourTypeName, color: line.hourTypeColor, hours: 0 };
    total.hours += line.totalHours;
    byType.set(line.hourTypeId, total);
  }
  return [...byType.values()].sort((a, b) => b.hours - a.hours);
}

export interface PersonBalance {
  userId: string;
  name: string;
  worked: number;
  expected: number;
  /** Worked minus expected: negative means behind. */
  difference: number;
}

/** Each person's worked vs. expected over all periods, sorted by name. */
export function personBalances(balance: HoursBalanceLine[]): PersonBalance[] {
  const byUser = new Map<string, PersonBalance>();
  for (const line of balance) {
    const person = byUser.get(line.userId) ?? { userId: line.userId, name: line.userFullName, worked: 0, expected: 0, difference: 0 };
    person.worked += line.workedHours;
    person.expected += line.expectedHours;
    person.difference += line.differenceHours;
    byUser.set(line.userId, person);
  }
  return [...byUser.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Billable hours out of the hours worked (also those without a project; the project hours
 * leave out leave); null when nobody logged on a project.
 */
export function billableShare(lines: ProjectHoursLine[]): { billable: number; total: number } | null {
  if (!lines.some((l) => l.projectId !== null)) return null;
  const total = lines.reduce((sum, l) => sum + l.totalHours, 0);
  const billable = lines.filter((l) => l.projectId && l.isBillable).reduce((sum, l) => sum + l.totalHours, 0);
  return { billable, total };
}

/** A CSS conic gradient with the parts one after another; the page lays a disc on top for the hole. */
export function donutBackground(parts: { value: number; color: string }[], emptyColor = "var(--line)"): string {
  const total = parts.reduce((sum, p) => sum + Math.max(p.value, 0), 0);
  if (total <= 0) return `conic-gradient(${emptyColor} 0% 100%)`;

  let at = 0;
  const stops = parts.map((p) => {
    const from = at;
    at += (Math.max(p.value, 0) / total) * 100;
    return `${p.color} ${round(from)}% ${round(at)}%`;
  });
  return `conic-gradient(${stops.join(", ")})`;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** A label short enough to sit under a bar: "W43", "Oct", "19 Oct". */
export function shortPeriodLabel(start: string, grouping: ReportGrouping, language?: string): string {
  const date = parseISO(start);
  if (grouping === "Week") return `W${getISOWeek(date)}`;
  const locale = dateLocale(language);
  return grouping === "Month"
    ? date.toLocaleDateString(locale, { month: "short" })
    : date.toLocaleDateString(locale, { day: "numeric", month: "short" });
}

/** The colors of the clients and activities in the charts, in this order; they read in light and dark mode. */
export const SERIES_COLORS = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#0ca30c", "#7b6ee0", "#e34948"];
/** The hours without a client or activity, and the ones past the eighth. */
export const NONE_COLOR = "#a3a8a0";

/**
 * A color per client or activity, the biggest first, so a donut and the trend show each one in
 * the same color. The hours without one are grey, and so is everything past the eighth.
 */
export function seriesColors(lines: { id: string | null; totalHours: number }[]): (id: string | null) => string {
  const colors = new Map<string, string>();
  [...lines]
    .filter((l): l is { id: string; totalHours: number } => l.id !== null)
    .sort((a, b) => b.totalHours - a.totalHours)
    .slice(0, SERIES_COLORS.length)
    .forEach((l, i) => colors.set(l.id, SERIES_COLORS[i]));
  return (id) => (id !== null && colors.get(id)) || NONE_COLOR;
}

export interface BreakdownColumn {
  key: string;
  label: string;
  total: number;
  /** The hours per client or activity id; "" for the hours without one. */
  hours: Map<string, number>;
}

export interface BreakdownSeries {
  id: string | null;
  name: string | null;
  total: number;
}

/** The key of a series in {@link BreakdownColumn.hours}. */
export const seriesKey = (id: string | null) => id ?? "";

/** The breakdown's cells as columns (periods or people, in the order given) and series (biggest first, the rest last). */
export function pivotBreakdown(cells: HoursBreakdownCell[]): { columns: BreakdownColumn[]; series: BreakdownSeries[] } {
  const columns = new Map<string, BreakdownColumn>();
  const series = new Map<string, BreakdownSeries>();
  for (const cell of cells) {
    const column = columns.get(cell.columnKey) ?? { key: cell.columnKey, label: cell.columnLabel, total: 0, hours: new Map() };
    const key = seriesKey(cell.id);
    column.hours.set(key, (column.hours.get(key) ?? 0) + cell.totalHours);
    column.total += cell.totalHours;
    columns.set(cell.columnKey, column);

    const line = series.get(key) ?? { id: cell.id, name: cell.name, total: 0 };
    line.total += cell.totalHours;
    series.set(key, line);
  }
  return {
    columns: [...columns.values()],
    series: [...series.values()].sort((a, b) => Number(a.id === null) - Number(b.id === null) || b.total - a.total)
  };
}

/** The biggest projects, and the hours of the rest together. */
export function topWithOther(lines: ProjectHoursLine[], count: number): { top: ProjectHoursLine[]; otherHours: number } {
  const sorted = [...lines].sort((a, b) => b.totalHours - a.totalHours);
  return { top: sorted.slice(0, count), otherHours: sorted.slice(count).reduce((sum, l) => sum + l.totalHours, 0) };
}

export interface TreemapBlock {
  /** Null for the projects without a client and the hours without a project. */
  clientName: string | null;
  hours: number;
  /** Left edge and width, in percent of the whole. */
  x: number;
  width: number;
  /** Top edge and height in percent of the client's block. */
  projects: { id: string | null; name: string | null; hours: number; y: number; height: number }[];
}

/**
 * A block per client, side by side and as wide as its share of the hours, split top to bottom
 * into its projects. Biggest first; the hours without a client last.
 */
export function treemapLayout(lines: ProjectHoursLine[]): TreemapBlock[] {
  const total = lines.reduce((sum, l) => sum + l.totalHours, 0);
  if (total <= 0) return [];

  const byClient = new Map<string, ProjectHoursLine[]>();
  for (const line of lines) {
    const key = line.clientName ?? "";
    byClient.set(key, [...(byClient.get(key) ?? []), line]);
  }

  let x = 0;
  return [...byClient.entries()]
    .map(([key, projects]) => ({ clientName: key || null, projects, hours: projects.reduce((sum, l) => sum + l.totalHours, 0) }))
    .sort((a, b) => Number(a.clientName === null) - Number(b.clientName === null) || b.hours - a.hours)
    .map((client) => {
      const width = round((client.hours / total) * 100);
      let y = 0;
      const block: TreemapBlock = {
        clientName: client.clientName,
        hours: client.hours,
        x: round(x),
        width,
        projects: [...client.projects]
          .sort((a, b) => b.totalHours - a.totalHours)
          .map((p) => {
            const height = round((p.totalHours / client.hours) * 100);
            const part = { id: p.projectId, name: p.projectName, hours: p.totalHours, y: round(y), height };
            y += height;
            return part;
          })
      };
      x += width;
      return block;
    });
}
