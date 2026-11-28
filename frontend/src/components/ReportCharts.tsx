import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { CSSProperties, ReactNode } from "react";
import type { GroupedHoursLine, HoursBalanceLine, HoursBreakdownCell, HoursReport, LeaveBalance, ProjectHoursLine, ReportSplits } from "../types";
import { HoursPerToggle } from "./HoursPerToggle";
import { hoursToHm } from "../utils/dateRange";
import { localToday, signedHm } from "../utils/hoursOverview";
import {
  NONE_COLOR,
  billableShare,
  donutBackground,
  hourTypeTotals,
  periodTotals,
  personBalances,
  pivotBreakdown,
  seriesColors,
  seriesKey,
  shortPeriodLabel,
  topWithOther,
  treemapLayout
} from "../utils/reportCharts";

const LEAVE_PENDING = "var(--warn)";
const LEAVE_LEFT = "var(--line)";
const NOT_BILLABLE = "var(--ink-soft)";
/** The projects shown one by one; the rest share an "Other" bar. */
const TOP_PROJECTS = 8;
/** The chart colors that are light enough for dark text on them (see SERIES_COLORS). */
const LIGHT_COLORS = new Set(["#1baf7a", "#eda100", "#e87ba4", "#0ca30c", NONE_COLOR]);
const inkOn = (color: string) => (LIGHT_COLORS.has(color) ? "#182019" : "#ffffff");

interface ReportChartsProps {
  report: HoursReport;
  /** Empty with a project filter: worked vs. expected is about all of someone's hours. */
  balance: HoursBalanceLine[];
  /** The hours worked per project, client and activity; leave isn't in any of them. */
  splits: ReportSplits;
  /** Null when leave couldn't be loaded; the leave parts are then left out. */
  leave: LeaveBalance[] | null;
  leaveYear: number;
}

/** The report's numbers as charts: the same data, filters and scope as the tables. */
export function ReportCharts({ report, balance, splits, leave, leaveYear }: ReportChartsProps) {
  const { t } = useTranslation();

  if (report.lines.length === 0) {
    return <p className="empty-state">{t('reports.emptyState')}</p>;
  }

  const people = personBalances(balance);
  const expected = balance.length > 0 ? people.reduce((sum, p) => sum + p.expected, 0) : null;
  const difference = people.reduce((sum, p) => sum + p.difference, 0);
  const share = billableShare(splits.projectLines);
  // A chart only shows when the company uses what it splits by.
  const hasProjects = splits.projectLines.some((l) => l.projectId !== null);
  const hasClients = splits.clientLines.some((l) => l.id !== null);
  const hasActivities = splits.activityLines.some((l) => l.id !== null);
  // The same color for a client or activity in every chart.
  const clientColor = seriesColors(splits.clientLines);
  const activityColor = seriesColors(splits.activityLines);
  const peopleWithHours = new Set(splits.activityPeople.map((c) => c.columnKey)).size;
  const leaveWithAllowance = (leave ?? []).filter((l) => l.allowanceHours !== null || l.usedHours > 0 || l.pendingHours > 0);

  return (
    <div className="report-charts">
      <div className="report-charts__kpis">
        <Kpi label={t('reports.charts.logged')} value={hoursToHm(report.grandTotalHours)}
          note={expected !== null ? t('reports.charts.ofScheduled', { hours: hoursToHm(expected) }) : undefined} />
        {expected !== null && (
          <Kpi
            label={t('reports.charts.balance')}
            value={signedHm(difference)}
            tone={difference <= -0.25 ? "behind" : difference >= 0.25 ? "plus" : undefined}
            note={t(difference <= -0.25 ? 'reports.charts.behind' : difference >= 0.25 ? 'reports.charts.ahead' : 'reports.charts.even')}
          />
        )}
        {share && (
          <Kpi
            label={t('reports.charts.billable')}
            value={percent(share.billable, share.total)}
            note={t('reports.charts.billableHours', { hours: hoursToHm(share.billable) })}
            ring={<Donut size="small" label={t('reports.charts.billableRing')}
              parts={[{ value: share.billable, color: "var(--color-primary)" }, { value: share.total - share.billable, color: LEAVE_LEFT }]} />}
          />
        )}
        {leaveWithAllowance.length === 1 && <MyLeaveKpi leave={leaveWithAllowance[0]} />}
        {leaveWithAllowance.length > 1 && (
          <Kpi
            label={t('reports.charts.leaveTaken', { year: leaveYear })}
            value={hoursToHm(sum(leaveWithAllowance, (l) => l.usedHours))}
            note={t('reports.charts.leavePending', { hours: hoursToHm(sum(leaveWithAllowance, (l) => l.pendingHours)) })}
          />
        )}
      </div>

      <PeriodChart report={report} balance={balance} />

      <div className="report-charts__grid">
        <HourTypeDonut report={report} />
        {hasActivities && (
          <SplitDonut id="activities" title={t('reports.perTitle.activity')} lines={splits.activityLines}
            colorOf={activityColor} noneLabel={t('reports.perNone.activity')} />
        )}
        {hasClients && (
          <SplitDonut id="clients" title={t('reports.perTitle.client')} lines={splits.clientLines}
            colorOf={clientColor} noneLabel={t('reports.perNone.client')} />
        )}
        {hasProjects && <ProjectBars lines={splits.projectLines} />}
      </div>

      {(hasActivities || hasClients) && (
        <TrendChart
          grouping={report.grouping}
          activity={hasActivities ? { cells: splits.activityPeriods, colorOf: activityColor } : null}
          client={hasClients ? { cells: splits.clientPeriods, colorOf: clientColor } : null}
        />
      )}

      {hasClients && hasProjects && <ClientProjectTreemap lines={splits.projectLines} colorOf={(name) =>
        clientColor(splits.clientLines.find((l) => l.name === name)?.id ?? null)} />}

      {hasActivities && peopleWithHours > 1 && <WhoWorksOnWhat cells={splits.activityPeople} />}

      {(people.length > 1 || leaveWithAllowance.length > 0) && (
        <div className="report-charts__grid">
          {people.length > 1 && <PersonBalanceBars people={people} />}
          {leaveWithAllowance.length > 1 && <LeaveBars leave={leaveWithAllowance} year={leaveYear} />}
          {leaveWithAllowance.length === 1 && <MyLeaveDonut leave={leaveWithAllowance[0]} year={leaveYear} />}
        </div>
      )}
    </div>
  );
}

function Kpi({ label, value, note, tone, ring }: {
  label: string; value: string; note?: string; tone?: "plus" | "behind"; ring?: JSX.Element;
}) {
  return (
    <div className="report-charts__card report-charts__kpi">
      <div>
        <div className="report-charts__kpi-label">{label}</div>
        <div className={tone ? `report-charts__kpi-value report-charts__kpi-value--${tone}` : "report-charts__kpi-value"}>{value}</div>
        {note && <div className="report-charts__kpi-note">{note}</div>}
      </div>
      {ring}
    </div>
  );
}

function MyLeaveKpi({ leave }: { leave: LeaveBalance }) {
  const { t } = useTranslation();
  if (leave.remainingHours === null) {
    return <Kpi label={t('reports.charts.leaveTaken', { year: leave.year })} value={hoursToHm(leave.usedHours)} note={t('reports.charts.noAllowance')} />;
  }
  return (
    <Kpi
      label={t('reports.charts.leaveLeft', { year: leave.year })}
      value={leave.remainingHours < 0 ? signedHm(leave.remainingHours) : hoursToHm(leave.remainingHours)}
      note={t('reports.charts.leaveUsedPending', { used: hoursToHm(leave.usedHours), pending: hoursToHm(leave.pendingHours) })}
    />
  );
}

/** Worked per period, with the schedule as a line on each bar; the period that holds today is still running. */
function PeriodChart({ report, balance }: { report: HoursReport; balance: HoursBalanceLine[] }) {
  const { t, i18n } = useTranslation();
  const periods = periodTotals(report.lines, balance);
  const hasSchedule = periods.some((p) => p.expected !== null);
  const max = Math.max(...periods.map((p) => Math.max(p.worked, p.expected ?? 0)), 1);
  const today = localToday();
  const pct = (hours: number) => `${(hours / max) * 100}%`;

  return (
    <section className="report-charts__card" aria-labelledby="report-charts-periods">
      <div className="report-charts__head">
        <div>
          <h2 id="report-charts-periods" className="report-charts__title">
            {hasSchedule ? t('reports.charts.periodsTitle') : t('reports.charts.periodsTitleWorked')}
          </h2>
          {hasSchedule && <p className="form__hint">{t('reports.charts.periodsHint')}</p>}
        </div>
        <div className="report-charts__legend">
          <span><span className="report-charts__swatch" style={{ background: "var(--color-primary)" }} />{t('reports.charts.worked')}</span>
          <span><span className="report-charts__swatch report-charts__swatch--running" />{t('reports.charts.running')}</span>
          {hasSchedule && <span><span className="report-charts__swatch report-charts__swatch--line" />{t('reports.charts.scheduled')}</span>}
        </div>
      </div>
      <div className="report-charts__scroll">
        <ol className="report-charts__columns" style={{ "--columns": periods.length } as CSSProperties}>
          {periods.map((p) => {
            const running = p.start <= today && today <= p.end;
            const label = shortPeriodLabel(p.start, report.grouping, i18n.language);
            const summary = p.expected !== null
              ? t('reports.charts.periodSummary', { period: label, worked: hoursToHm(p.worked), expected: hoursToHm(p.expected) })
              : `${label}: ${hoursToHm(p.worked)}`;
            return (
              <li key={p.start} className="report-charts__column" title={summary}>
                <span className="report-charts__column-value">{hoursToHm(p.worked)}</span>
                <span className="report-charts__plot" aria-hidden="true">
                  <span className={running ? "report-charts__bar report-charts__bar--running" : "report-charts__bar"} style={{ height: pct(p.worked) }} />
                  {p.expected !== null && p.expected > 0 && <span className="report-charts__target" style={{ bottom: pct(p.expected) }} />}
                </span>
                <span className="report-charts__column-label">{label}</span>
                <span className="visually-hidden">{summary}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/** The hours worked on the biggest projects; the rest together as "Other". */
function ProjectBars({ lines }: { lines: ProjectHoursLine[] }) {
  const { t } = useTranslation();
  const total = sum(lines, (l) => l.totalHours);
  const { top, otherHours } = topWithOther(lines, TOP_PROJECTS);
  const max = Math.max(...top.map((l) => l.totalHours), otherHours, 1);
  const otherCount = lines.length - top.length;

  return (
    <section className="report-charts__card" aria-labelledby="report-charts-projects">
      <h2 id="report-charts-projects" className="report-charts__title">{t('reports.perTitle.project')}</h2>
      <p className="form__hint">{t('reports.charts.projectsHint')}</p>
      <ul className="report-charts__bars">
        {top.map((line) => (
          <li key={line.projectId ?? "none"}>
            <div className="report-charts__bar-row">
              <span>
                <strong>{line.projectName ?? t('reports.noProject')}</strong>
                {line.clientName && <span className="report-charts__muted"> {line.clientName}</span>}
              </span>
              <span className="report-charts__muted report-charts__num">{hoursToHm(line.totalHours)} · {percent(line.totalHours, total)}</span>
            </div>
            <span className="report-charts__track" aria-hidden="true">
              <span style={{ width: `${(line.totalHours / max) * 100}%`, background: line.projectId && line.isBillable ? "var(--color-primary)" : NOT_BILLABLE }} />
            </span>
          </li>
        ))}
        {otherCount > 0 && (
          <li>
            <div className="report-charts__bar-row">
              <span className="report-charts__muted">{t('reports.charts.otherProjects', { count: otherCount })}</span>
              <span className="report-charts__muted report-charts__num">{hoursToHm(otherHours)} · {percent(otherHours, total)}</span>
            </div>
            <span className="report-charts__track" aria-hidden="true">
              <span style={{ width: `${(otherHours / max) * 100}%`, background: NOT_BILLABLE }} />
            </span>
          </li>
        )}
      </ul>
    </section>
  );
}

/** The hours worked per client or activity as a ring, with the hours and share of each. */
function SplitDonut({ id, title, lines, colorOf, noneLabel }: {
  id: string; title: string; lines: GroupedHoursLine[]; colorOf: (id: string | null) => string; noneLabel: string;
}) {
  const { t } = useTranslation();
  const total = sum(lines, (l) => l.totalHours);
  const sorted = [...lines].sort((a, b) => Number(a.id === null) - Number(b.id === null) || b.totalHours - a.totalHours);

  return (
    <section className="report-charts__card" aria-labelledby={`report-charts-${id}`}>
      <h2 id={`report-charts-${id}`} className="report-charts__title">{title}</h2>
      <p className="form__hint">{t('reports.charts.workedShareHint')}</p>
      <div className="report-charts__donut-row">
        <Donut label={title} parts={sorted.map((line) => ({ value: line.totalHours, color: colorOf(line.id) }))}>
          <strong>{hoursToHm(total)}</strong>
          <span>{t('reports.charts.workedShort')}</span>
        </Donut>
        <ul className="report-charts__legend-list">
          {sorted.map((line) => (
            <li key={line.id ?? "none"}>
              <span className="report-charts__swatch" style={{ background: colorOf(line.id) }} />
              <span className={line.name ? "report-charts__legend-name" : "report-charts__legend-name report-charts__muted"}>
                {line.name ?? noneLabel}
              </span>
              <span className="report-charts__num">{hoursToHm(line.totalHours)}</span>
              <span className="report-charts__muted report-charts__num report-charts__pct">{percent(line.totalHours, total)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

type TrendBy = "activity" | "client";

/** Each period's hours worked as a stacked bar, per activity or per client: how the mix changes. */
function TrendChart({ grouping, activity, client }: {
  grouping: HoursReport["grouping"];
  activity: { cells: HoursBreakdownCell[]; colorOf: (id: string | null) => string } | null;
  client: { cells: HoursBreakdownCell[]; colorOf: (id: string | null) => string } | null;
}) {
  const { t, i18n } = useTranslation();
  const [chosen, setChosen] = useState<TrendBy>(activity ? "activity" : "client");
  const by: TrendBy = chosen === "activity" ? (activity ? "activity" : "client") : client ? "client" : "activity";
  const data = (by === "activity" ? activity : client)!;
  const { columns, series } = pivotBreakdown(data.cells);
  const max = Math.max(...columns.map((c) => c.total), 1);
  const noneLabel = t(`reports.perNone.${by}`);
  const options: TrendBy[] = [...(activity ? ["activity" as const] : []), ...(client ? ["client" as const] : [])];

  return (
    <section className="report-charts__card" aria-labelledby="report-charts-trend">
      <div className="report-charts__head">
        <div>
          <h2 id="report-charts-trend" className="report-charts__title">{t(`reports.charts.trendTitle.${by}`)}</h2>
          <p className="form__hint">{t('reports.charts.trendHint')}</p>
        </div>
        <HoursPerToggle value={by} options={options} onChange={(value) => setChosen(value as TrendBy)} />
      </div>
      <div className="report-charts__legend">
        {series.map((s) => (
          <span key={seriesKey(s.id)}>
            <span className="report-charts__swatch" style={{ background: data.colorOf(s.id) }} />{s.name ?? noneLabel}
          </span>
        ))}
      </div>
      {columns.length === 0 ? (
        <p className="empty-state">{t('reports.emptyState')}</p>
      ) : (
        <div className="report-charts__scroll">
          <ol className="report-charts__columns" style={{ "--columns": columns.length } as CSSProperties}>
            {columns.map((column) => {
              const label = shortPeriodLabel(column.key, grouping, i18n.language);
              const summary = `${label}: ${series
                .filter((s) => column.hours.get(seriesKey(s.id)))
                .map((s) => `${s.name ?? noneLabel} ${hoursToHm(column.hours.get(seriesKey(s.id)) ?? 0)}`)
                .join(", ")}`;
              return (
                <li key={column.key} className="report-charts__column" title={summary}>
                  <span className="report-charts__column-value">{hoursToHm(column.total)}</span>
                  <span className="report-charts__plot" aria-hidden="true">
                    <span className="report-charts__stacked" style={{ height: `${(column.total / max) * 100}%` }}>
                      {series.map((s) => {
                        const hours = column.hours.get(seriesKey(s.id)) ?? 0;
                        return hours > 0 && (
                          <span key={seriesKey(s.id)} style={{ flexGrow: hours, background: data.colorOf(s.id) }} />
                        );
                      })}
                    </span>
                  </span>
                  <span className="report-charts__column-label">{label}</span>
                  <span className="visually-hidden">{summary}</span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}

/** A block per client as wide as its share of the hours, split into its projects. */
function ClientProjectTreemap({ lines, colorOf }: { lines: ProjectHoursLine[]; colorOf: (clientName: string | null) => string }) {
  const { t } = useTranslation();
  const blocks = treemapLayout(lines);

  return (
    <section className="report-charts__card" aria-labelledby="report-charts-treemap">
      <h2 id="report-charts-treemap" className="report-charts__title">{t('reports.charts.treemapTitle')}</h2>
      <p className="form__hint">{t('reports.charts.treemapHint')}</p>
      <div className="report-charts__treemap">
        {blocks.map((block) => {
          const color = colorOf(block.clientName);
          const clientName = block.clientName ?? t('reports.perNone.client');
          return (
            <div key={block.clientName ?? "none"} className="report-charts__treemap-client"
              style={{ left: `${block.x}%`, width: `${block.width}%` }}>
              {block.projects.map((project, i) => {
                const name = project.name ?? t('reports.noProject');
                // Text only where it fits (a line for the project, two with the client's name);
                // the tooltip always has it.
                const roomy = block.width >= 7 && project.height >= 10;
                const withClient = i === 0 && project.height >= 18;
                return (
                  <div key={project.id ?? "none"} className="report-charts__treemap-project"
                    title={`${clientName} · ${name}: ${hoursToHm(project.hours)}`}
                    style={{ top: `${project.y}%`, height: `${project.height}%`, background: color, color: inkOn(color) }}>
                    {roomy && (
                      <>
                        {withClient && <strong>{clientName}</strong>}
                        <span>{name} · {hoursToHm(project.hours)}</span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      <ul className="visually-hidden">
        {blocks.map((block) => (
          <li key={block.clientName ?? "none"}>
            {block.clientName ?? t('reports.perNone.client')}: {hoursToHm(block.hours)} (
            {block.projects.map((p) => `${p.name ?? t('reports.noProject')} ${hoursToHm(p.hours)}`).join(", ")})
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A person per row and an activity per column; the more hours, the darker the cell. */
function WhoWorksOnWhat({ cells }: { cells: HoursBreakdownCell[] }) {
  const { t } = useTranslation();
  const { columns: people, series: activities } = pivotBreakdown(cells);
  const max = Math.max(...cells.map((c) => c.totalHours), 1);
  const sorted = [...people].sort((a, b) => a.label.localeCompare(b.label));

  return (
    <section className="report-charts__card" aria-labelledby="report-charts-matrix">
      <h2 id="report-charts-matrix" className="report-charts__title">{t('reports.charts.matrixTitle')}</h2>
      <p className="form__hint">{t('reports.charts.matrixHint')}</p>
      <div className="table-scroll">
        <table className="report-charts__matrix">
          <thead>
            <tr>
              <th scope="col"><span className="visually-hidden">{t('reports.table.employee')}</span></th>
              {activities.map((a) => (
                <th key={seriesKey(a.id)} scope="col" className={a.name ? undefined : "report-charts__muted"}>
                  {a.name ?? t('reports.perNone.activity')}
                </th>
              ))}
              <th scope="col">{t('reports.charts.total')}</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((person) => (
              <tr key={person.key}>
                <th scope="row">{person.label}</th>
                {activities.map((a) => {
                  const hours = person.hours.get(seriesKey(a.id)) ?? 0;
                  const strength = Math.round((hours / max) * 85);
                  return (
                    <td key={seriesKey(a.id)} className="report-charts__num" style={hours > 0 ? {
                      background: `color-mix(in srgb, var(--color-primary) ${strength}%, transparent)`,
                      color: strength > 45 ? "var(--color-on-primary)" : undefined
                    } : undefined}>
                      {hours > 0 ? hoursToHm(hours) : "–"}
                    </td>
                  );
                })}
                <td className="report-charts__num report-charts__matrix-total">{hoursToHm(person.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function HourTypeDonut({ report }: { report: HoursReport }) {
  const { t } = useTranslation();
  const types = hourTypeTotals(report.lines);

  return (
    <section className="report-charts__card" aria-labelledby="report-charts-types">
      <h2 id="report-charts-types" className="report-charts__title">{t('reports.charts.typesTitle')}</h2>
      <p className="form__hint">{t('reports.charts.typesHint')}</p>
      <div className="report-charts__donut-row">
        <Donut label={t('reports.charts.typesTitle')} parts={types.map((type) => ({ value: type.hours, color: type.color }))}>
          <strong>{hoursToHm(report.grandTotalHours)}</strong>
          <span>{t('reports.charts.loggedShort')}</span>
        </Donut>
        <ul className="report-charts__legend-list">
          {types.map((type) => (
            <li key={type.id}>
              <span className="report-charts__swatch" style={{ background: type.color }} />
              <span className="report-charts__legend-name">{type.name}</span>
              <span className="report-charts__num">{hoursToHm(type.hours)}</span>
              <span className="report-charts__muted report-charts__num report-charts__pct">{percent(type.hours, report.grandTotalHours)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Behind to the left, ahead to the right of a middle line, all on one scale. */
function PersonBalanceBars({ people }: { people: ReturnType<typeof personBalances> }) {
  const { t } = useTranslation();
  const max = Math.max(...people.map((p) => Math.abs(p.difference)), 1);
  const width = (hours: number) => `${(Math.abs(hours) / max) * 100}%`;

  return (
    <section className="report-charts__card" aria-labelledby="report-charts-people">
      <h2 id="report-charts-people" className="report-charts__title">{t('reports.charts.peopleTitle')}</h2>
      <p className="form__hint">{t('reports.charts.peopleHint')}</p>
      <ul className="report-charts__people">
        {people.map((p) => (
          <li key={p.userId}>
            <span className="report-charts__name">{p.name}</span>
            <span className="report-charts__diverging" aria-hidden="true">
              <span>{p.difference < 0 && <span className="report-charts__behind" style={{ width: width(p.difference) }} />}</span>
              <span>{p.difference > 0 && <span className="report-charts__ahead" style={{ width: width(p.difference) }} />}</span>
            </span>
            <span className={`report-charts__num report-charts__diff${p.difference < 0 ? " report-charts__diff--behind" : p.difference > 0 ? " report-charts__diff--plus" : ""}`}>
              {signedHm(p.difference)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function LeaveLegend() {
  const { t } = useTranslation();
  return (
    <div className="report-charts__legend">
      <span><span className="report-charts__swatch" style={{ background: "var(--color-primary)" }} />{t('reports.charts.used')}</span>
      <span><span className="report-charts__swatch" style={{ background: LEAVE_PENDING }} />{t('reports.charts.pending')}</span>
      <span><span className="report-charts__swatch" style={{ background: LEAVE_LEFT }} />{t('reports.charts.left')}</span>
    </div>
  );
}

/** "17h left", or "8h over the allowance" for someone who took more than they had. */
function useLeftText() {
  const { t } = useTranslation();
  return (remaining: number) =>
    remaining < 0
      ? t('reports.charts.overAllowance', { hours: hoursToHm(-remaining) })
      : t('reports.charts.leftHours', { hours: hoursToHm(remaining) });
}

function LeaveBars({ leave, year }: { leave: LeaveBalance[]; year: number }) {
  const { t } = useTranslation();
  const leftText = useLeftText();
  // People without an allowance are drawn on the biggest allowance's scale.
  const scale = Math.max(...leave.map((l) => l.allowanceHours ?? l.usedHours + l.pendingHours), 1);

  return (
    <section className="report-charts__card" aria-labelledby="report-charts-leave">
      <h2 id="report-charts-leave" className="report-charts__title">{t('reports.charts.leaveTitle', { year })}</h2>
      <p className="form__hint">{t('reports.charts.leaveHint')}</p>
      <LeaveLegend />
      <ul className="report-charts__people">
        {leave.map((l) => {
          const of = l.allowanceHours ?? scale;
          return (
            <li key={l.userId}>
              <span className="report-charts__name">{l.userFullName}</span>
              <span className="report-charts__stack" aria-hidden="true">
                <span style={{ width: `${Math.min(l.usedHours / of, 1) * 100}%`, background: "var(--color-primary)" }} />
                <span style={{ width: `${Math.min(l.pendingHours / of, 1) * 100}%`, background: LEAVE_PENDING }} />
              </span>
              <span className="report-charts__muted report-charts__num report-charts__leave-left">
                {l.remainingHours === null ? t('reports.charts.noAllowance') : leftText(l.remainingHours)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function MyLeaveDonut({ leave, year }: { leave: LeaveBalance; year: number }) {
  const { t } = useTranslation();
  const remaining = leave.remainingHours ?? 0;
  const left = Math.max(remaining, 0);

  return (
    <section className="report-charts__card" aria-labelledby="report-charts-leave">
      <h2 id="report-charts-leave" className="report-charts__title">{t('reports.charts.leaveTitle', { year })}</h2>
      <p className="form__hint">
        {leave.allowanceHours !== null ? t('reports.charts.allowanceOf', { hours: hoursToHm(leave.allowanceHours) }) : t('reports.charts.noAllowance')}
      </p>
      <div className="report-charts__donut-row">
        <Donut label={t('reports.charts.leaveTitle', { year })} parts={[
          { value: leave.usedHours, color: "var(--color-primary)" },
          { value: leave.pendingHours, color: LEAVE_PENDING },
          { value: Math.max(left, 0), color: LEAVE_LEFT }
        ]}>
          <strong>{leave.remainingHours === null ? hoursToHm(leave.usedHours) : remaining < 0 ? signedHm(remaining) : hoursToHm(left)}</strong>
          <span>{leave.remainingHours === null ? t('reports.charts.used') : remaining < 0 ? t('reports.charts.over') : t('reports.charts.left')}</span>
        </Donut>
        <ul className="report-charts__legend-list">
          <li><span className="report-charts__swatch" style={{ background: "var(--color-primary)" }} /><span className="report-charts__legend-name">{t('reports.charts.used')}</span><span className="report-charts__num">{hoursToHm(leave.usedHours)}</span></li>
          <li><span className="report-charts__swatch" style={{ background: LEAVE_PENDING }} /><span className="report-charts__legend-name">{t('reports.charts.pending')}</span><span className="report-charts__num">{hoursToHm(leave.pendingHours)}</span></li>
          {leave.remainingHours !== null && (
            <li><span className="report-charts__swatch" style={{ background: LEAVE_LEFT }} /><span className="report-charts__legend-name">{t('reports.charts.left')}</span><span className="report-charts__num">{hoursToHm(left)}</span></li>
          )}
        </ul>
      </div>
    </section>
  );
}

/** A ring drawn with a conic gradient; the children sit in the hole. */
function Donut({ parts, label, size = "large", children }: {
  parts: { value: number; color: string }[]; label: string; size?: "large" | "small"; children?: ReactNode;
}) {
  return (
    <div className={`report-charts__donut report-charts__donut--${size}`} role="img" aria-label={label}
      style={{ background: donutBackground(parts) }}>
      <div className="report-charts__donut-hole">{children}</div>
    </div>
  );
}

const sum = <T,>(items: T[], pick: (item: T) => number) => items.reduce((total, item) => total + pick(item), 0);
const percent = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "0%");
