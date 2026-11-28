import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { format, startOfMonth } from "date-fns";
import {
  downloadGroupedHoursCsv,
  downloadHoursBalanceCsv,
  downloadHoursReportCsv,
  downloadProjectHoursCsv,
  downloadTimeEntriesCsv,
  getGroupedHours,
  getHoursBalance,
  getHoursBreakdown,
  getHoursReport,
  getProjectHours
} from "../api/reportsApi";
import { projectsApi } from "../api/projectsApi";
import { activitiesApi } from "../api/activitiesApi";
import { HoursPerToggle } from "../components/HoursPerToggle";
import { extractErrorMessage } from "../api/client";
import { getLockedMonths, lockMonth, unlockMonth } from "../api/lockedMonthsApi";
import { getLeaveBalances } from "../api/leaveApi";
import { ReportCharts } from "../components/ReportCharts";
import { useAuth } from "../auth/AuthContext";
import { monthKey } from "../utils/lockedMonths";
import { formatDayLabel } from "../utils/dateRange";
import { HourTypeBadge } from "../components/HourTypeBadge";
import { useConfirm } from "../components/ConfirmDialog";
import type {
  GroupedHoursLine, HoursBalanceLine, HoursBreakdownCell, HoursPer, HoursPerView, HoursReport, LeaveBalance, LockedMonth, Project,
  ProjectHoursLine, ReportGrouping, ReportSplits
} from "../types";
import { hoursToHm } from "../utils/dateRange";
import { signedHm } from "../utils/hoursOverview";

const TABS = ["charts", "tables"] as const;
type ReportsTab = (typeof TABS)[number];

/** The last tab someone opened, so Reports comes back on it in this browser. */
const TAB_STORAGE_KEY = "timetracker.reports.tab";

function isTab(value: string | null): value is ReportsTab {
  return value !== null && (TABS as readonly string[]).includes(value);
}

function readStoredTab(): ReportsTab | null {
  try {
    const stored = localStorage.getItem(TAB_STORAGE_KEY);
    return isTab(stored) ? stored : null;
  } catch {
    return null;
  }
}

const HOURS_PER: readonly HoursPer[] = ["project", "client", "activity"];

function storeTab(tab: ReportsTab) {
  try {
    localStorage.setItem(TAB_STORAGE_KEY, tab);
  } catch {
    // Storage can be unavailable (private mode); Reports then opens on the charts.
  }
}

export function ReportsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  // The open tab lives in the address (?tab=tables), so links and the back button work; without
  // one, Reports opens on the tab last used in this browser.
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get("tab");
  const tab: ReportsTab = isTab(requested) ? requested : readStoredTab() ?? "charts";
  // Changes one setting in the address and keeps the others.
  const setParam = (key: string, value: string | null) =>
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (value === null) next.delete(key);
      else next.set(key, value);
      return next;
    }, { replace: true });
  const selectTab = (id: ReportsTab) => {
    storeTab(id);
    setParam("tab", id === "charts" ? null : id);
  };

  function onTabKeyDown(e: React.KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
    selectTab(next);
    document.getElementById(`reports-tab-${next}`)?.focus();
  }

  const [from, setFrom] = useState(format(startOfMonth(new Date()), "yyyy-MM-dd"));
  const [to, setTo] = useState(format(new Date(), "yyyy-MM-dd"));
  const [grouping, setGrouping] = useState<ReportGrouping>("Week");
  const [report, setReport] = useState<HoursReport | null>(null);
  const [balance, setBalance] = useState<HoursBalanceLine[]>([]);
  const [projectHours, setProjectHours] = useState<ProjectHoursLine[]>([]);
  const [clientHours, setClientHours] = useState<GroupedHoursLine[]>([]);
  const [activityHours, setActivityHours] = useState<GroupedHoursLine[]>([]);
  const [hasActivities, setHasActivities] = useState(false);
  /** Only for the charts: per period and per person. */
  const [breakdowns, setBreakdowns] = useState<Pick<ReportSplits, "activityPeriods" | "clientPeriods" | "activityPeople">>({
    activityPeriods: [], clientPeriods: [], activityPeople: []
  });
  /** Leave of the year the dates end in; null when it couldn't be loaded (the charts then leave it out). */
  const [leave, setLeave] = useState<LeaveBalance[] | null>(null);
  const [leaveYear, setLeaveYear] = useState(new Date().getFullYear());
  const [projects, setProjects] = useState<Project[]>([]);
  /** "" for all hours, else only the hours on this project. */
  const [projectId, setProjectId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Only for the project filter: without it the reports still work.
    projectsApi.getAll(true).then(setProjects).catch(() => setProjects([]));
    // Only to offer hours per activity: without it they're per project and client.
    activitiesApi.getAll(true).then((a) => setHasActivities(a.length > 0)).catch(() => setHasActivities(false));
  }, []);

  // What the hours per project are split by lives in the address too (?by=client). Clients
  // and activities are only offered when the company has any.
  const hoursPerOptions = HOURS_PER.filter((option) =>
    option === "project" || (option === "client" ? projects.some((p) => p.clientId) : hasActivities));
  const requestedPer = searchParams.get("by") as HoursPer | null;
  const hoursPer: HoursPer = requestedPer && hoursPerOptions.includes(requestedPer) ? requestedPer : "project";
  const hoursPerView: HoursPerView = {
    by: hoursPer,
    options: hoursPerOptions,
    onChange: (by) => setParam("by", by === "project" ? null : by),
    projectLines: projectHours,
    groupedLines: hoursPer === "client" ? clientHours : hoursPer === "activity" ? activityHours : [],
    available: projectHours.some((l) => l.projectId !== null) || activityHours.some((l) => l.id !== null)
  };

  const project = projectId || undefined;

  async function runReport() {
    setLoading(true);
    setError(null);
    const year = Number(to.slice(0, 4)) || new Date().getFullYear();
    try {
      // Only for the charts: without them the report still works.
      const breakdown = (by: "client" | "activity", across: "period" | "person") =>
        getHoursBreakdown(by, across, from, to, grouping).catch((): HoursBreakdownCell[] => []);
      const [data, balanceData, projectData, leaveData, clientData, activityData, activityPeriods, clientPeriods, activityPeople] = await Promise.all([
        getHoursReport(from, to, grouping, undefined, project),
        // Worked vs. expected is about all of someone's hours, so not per project.
        project ? Promise.resolve([]) : getHoursBalance(from, to, grouping),
        getProjectHours(from, to),
        // Only for the charts: without it the report still works.
        getLeaveBalances(year).catch(() => null),
        // All three splits at once, so switching between them is instant and matches the dates that ran.
        getGroupedHours("client", from, to),
        getGroupedHours("activity", from, to),
        breakdown("activity", "period"),
        breakdown("client", "period"),
        breakdown("activity", "person")
      ]);
      setBreakdowns({ activityPeriods, clientPeriods, activityPeople });
      setClientHours(clientData);
      setActivityHours(activityData);
      setReport(data);
      setBalance(balanceData);
      setProjectHours(projectData);
      setLeave(leaveData);
      setLeaveYear(year);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  // The charts open with this month already filled in; later changes wait for "Run report".
  useEffect(() => {
    runReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleDownload(download: () => Promise<void>) {
    try {
      await download();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1>{t('reports.title')}</h1>
          <p className="page__subtitle">{t('reports.subtitle')}</p>
        </div>
      </div>

      <div className="panel">
        <div className="form__row form__row--reports">
          <label className="form__field">
            <span>{t('reports.from')}</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="form__field">
            <span>{t('reports.to')}</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <label className="form__field form__field--narrow">
            <span>{t('reports.groupBy')}</span>
            <select value={grouping} onChange={(e) => setGrouping(e.target.value as ReportGrouping)}>
              <option value="Day">{t('reports.grouping.day')}</option>
              <option value="Week">{t('reports.grouping.week')}</option>
              <option value="Month">{t('reports.grouping.month')}</option>
            </select>
          </label>
          {projects.length > 0 && (
            <label className="form__field">
              <span>{t('reports.project')}</span>
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">{t('reports.allProjects')}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.clientName ? `${p.name} (${p.clientName})` : p.name}
                    {p.isActive ? "" : ` – ${t('projects.statusArchived')}`}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="form__actions form__actions--inline">
            <button className="btn btn--primary" onClick={runReport} disabled={loading}>
              {loading ? t('common.running') : t('reports.runReport')}
            </button>
            {report && (
              <>
                <button className="btn btn--ghost" onClick={() => handleDownload(() => downloadHoursReportCsv(from, to, grouping, undefined, project))}>
                  {t('reports.downloadCsv')}
                </button>
                {!project && (
                  <button className="btn btn--ghost" onClick={() => handleDownload(() => downloadHoursBalanceCsv(from, to, grouping))}>
                    {t('reports.downloadBalanceCsv')}
                  </button>
                )}
                <button className="btn btn--ghost" onClick={() => handleDownload(() => downloadTimeEntriesCsv(from, to, undefined, project))}>
                  {t('reports.downloadEntriesCsv')}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {error && <p className="form__error">{error}</p>}

      <div className="tabs" role="tablist" aria-label={t('reports.title')} onKeyDown={onTabKeyDown}>
        {TABS.map((id) => (
          <button
            key={id}
            id={`reports-tab-${id}`}
            type="button"
            role="tab"
            className={id === tab ? "tabs__tab is-active" : "tabs__tab"}
            aria-selected={id === tab}
            aria-controls="reports-tabpanel"
            tabIndex={id === tab ? 0 : -1}
            onClick={() => selectTab(id)}
          >
            {t(`reports.tabs.${id}`)}
          </button>
        ))}
      </div>

      <div id="reports-tabpanel" role="tabpanel" aria-labelledby={`reports-tab-${tab}`}>
        {tab === "charts" && report && (
          <ReportCharts report={report} balance={balance} leave={leave} leaveYear={leaveYear}
            splits={{ projectLines: projectHours, clientLines: clientHours, activityLines: activityHours, ...breakdowns }} />
        )}

        {tab === "tables" && report && (
          <>
            <p className="page__subtitle">
              {t('reports.grandTotal')} <strong>{hoursToHm(report.grandTotalHours)}</strong> {t('reports.lines', { count: report.lines.length })}
            </p>
            <div className="table-scroll">
              <table className="list-view">
                <thead>
                  <tr>
                    <th>{t('reports.table.employee')}</th>
                    <th>{t('reports.table.type')}</th>
                    <th>{t('reports.table.period')}</th>
                    <th>{t('reports.table.range')}</th>
                    <th>{t('reports.table.entries')}</th>
                    <th>{t('reports.table.totalHours')}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.lines.map((line, idx) => (
                    <tr key={`${line.userId}-${line.hourTypeId}-${line.periodLabel}-${idx}`}>
                      <td>{line.userFullName}</td>
                      <td>
                        <HourTypeBadge name={line.hourTypeName} colorHex={line.hourTypeColor} />
                      </td>
                      <td>{line.periodLabel}</td>
                      <td>
                        {line.periodStart} → {line.periodEnd}
                      </td>
                      <td>{line.entryCount}</td>
                      <td>{hoursToHm(line.totalHours)}</td>
                    </tr>
                  ))}
                  {report.lines.length === 0 && (
                    <tr>
                      <td colSpan={6} className="empty-state">
                        {t('reports.emptyState')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {hoursPerView.available && (
              <HoursPerSection
                view={hoursPerView}
                onDownload={() => handleDownload(() => hoursPer === "project"
                  ? downloadProjectHoursCsv(from, to)
                  : downloadGroupedHoursCsv(hoursPer, from, to))}
              />
            )}

            {balance.length > 0 && (
              <>
                <h2 className="reports__section-title">{t('reports.balanceTitle')}</h2>
                <p className="form__hint">{t('reports.balanceHint')}</p>
                <div className="table-scroll">
                  <table className="list-view">
                    <thead>
                      <tr>
                        <th>{t('reports.table.employee')}</th>
                        <th>{t('reports.table.period')}</th>
                        <th>{t('reports.table.range')}</th>
                        <th>{t('reports.table.worked')}</th>
                        <th>{t('reports.table.expected')}</th>
                        <th>{t('reports.table.difference')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {balance.map((line) => (
                        <tr key={`${line.userId}-${line.periodLabel}`}>
                          <td>{line.userFullName}</td>
                          <td>{line.periodLabel}</td>
                          <td>
                            {line.periodStart} → {line.periodEnd}
                          </td>
                          <td>{hoursToHm(line.workedHours)}</td>
                          <td>{hoursToHm(line.expectedHours)}</td>
                          <td className={line.differenceHours < 0 ? "balance-negative" : undefined}>
                            {signedHm(line.differenceHours)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}

        {tab === "tables" && user?.role === "Employer" && <ClosedMonthsPanel />}
      </div>
    </div>
  );
}

/** Hours per project in the dates, with how many of them are billable. */
/** The hours per project, client or activity as a table, with a switch between them. */
function HoursPerSection({ view, onDownload }: { view: HoursPerView; onDownload: () => void }) {
  const { t } = useTranslation();
  const perProject = view.by === "project";
  const total = perProject
    ? view.projectLines.reduce((sum, l) => sum + l.totalHours, 0)
    : view.groupedLines.reduce((sum, l) => sum + l.totalHours, 0);
  const billable = perProject
    ? view.projectLines.filter((l) => l.projectId && l.isBillable).reduce((sum, l) => sum + l.totalHours, 0)
    : view.groupedLines.reduce((sum, l) => sum + l.billableHours, 0);

  return (
    <>
      <div className="reports__section-head">
        <h2 className="reports__section-title">{t(`reports.perTitle.${view.by}`)}</h2>
        <HoursPerToggle value={view.by} options={view.options} onChange={view.onChange} />
        <button className="btn btn--ghost btn--sm" onClick={onDownload}>
          {t(`reports.perDownload.${view.by}`)}
        </button>
      </div>
      <p className="form__hint">
        {t('reports.billableSummary', { billable: hoursToHm(billable), total: hoursToHm(total) })}
      </p>
      <div className="table-scroll">
        {perProject ? <ProjectHoursTable lines={view.projectLines} /> : <GroupedHoursTable by={view.by} lines={view.groupedLines} />}
      </div>
    </>
  );
}

function ProjectHoursTable({ lines }: { lines: ProjectHoursLine[] }) {
  const { t } = useTranslation();
  return (
    <table className="list-view">
      <thead>
        <tr>
          <th>{t('reports.table.project')}</th>
          <th>{t('reports.table.client')}</th>
          <th>{t('reports.table.billable')}</th>
          <th>{t('reports.table.entries')}</th>
          <th>{t('reports.table.totalHours')}</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={line.projectId ?? "none"}>
            <td>{line.projectName ?? <span className="list-view__notes">{t('reports.noProject')}</span>}</td>
            <td>{line.clientName ?? <span className="list-view__notes">—</span>}</td>
            <td>{line.projectId ? (line.isBillable ? t('reports.yes') : t('reports.no')) : <span className="list-view__notes">—</span>}</td>
            <td>{line.entryCount}</td>
            <td>{hoursToHm(line.totalHours)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Per client or activity a yes/no "billable" means nothing, so it shows the billable hours instead. */
function GroupedHoursTable({ by, lines }: { by: HoursPer; lines: GroupedHoursLine[] }) {
  const { t } = useTranslation();
  return (
    <table className="list-view">
      <thead>
        <tr>
          <th>{t(`reports.per.${by}`)}</th>
          <th>{t('reports.table.projects')}</th>
          <th>{t('reports.table.billableHours')}</th>
          <th>{t('reports.table.entries')}</th>
          <th>{t('reports.table.totalHours')}</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={line.id ?? "none"}>
            <td>{line.name ?? <span className="list-view__notes">{t(`reports.perNone.${by}`)}</span>}</td>
            <td>{line.projectCount}</td>
            <td>{hoursToHm(line.billableHours)}</td>
            <td>{line.entryCount}</td>
            <td>{hoursToHm(line.totalHours)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** How many months back the panel offers, counting the current one. */
const MONTHS_SHOWN = 12;

/**
 * Employers close a month once its hours are final (e.g. after payroll). Nobody can then
 * change hours in it, employers included, until it's unlocked here.
 */
function ClosedMonthsPanel() {
  const { t, i18n } = useTranslation();
  const { confirm } = useConfirm();
  const [locked, setLocked] = useState<Map<string, LockedMonth>>(new Map());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const months = await getLockedMonths();
      setLocked(new Map(months.map((m) => [monthKey(m.year, m.month), m])));
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const now = new Date();
  const months = Array.from({ length: MONTHS_SHOWN }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return { year: date.getFullYear(), month: date.getMonth() + 1, date };
  });
  const monthName = (date: Date) => date.toLocaleDateString(i18n.language, { month: "long", year: "numeric" });

  async function toggle(year: number, month: number, date: Date) {
    const key = monthKey(year, month);
    const isLocked = locked.has(key);
    if (
      !isLocked &&
      !(await confirm({
        title: t('lockedMonths.confirmLockTitle', { month: monthName(date) }),
        message: t('lockedMonths.confirmLock'),
        confirmLabel: t('lockedMonths.lock')
      }))
    ) {
      return;
    }

    setBusy(key);
    setError(null);
    try {
      if (isLocked) await unlockMonth(year, month);
      else await lockMonth(year, month);
      await load();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="panel">
      <h2>{t('lockedMonths.title')}</h2>
      <p className="form__hint">{t('lockedMonths.hint')}</p>
      {error && <p className="form__error">{error}</p>}
      <div className="table-scroll">
        <table className="list-view">
          <tbody>
            {months.map(({ year, month, date }) => {
              const key = monthKey(year, month);
              const lock = locked.get(key);
              return (
                <tr key={key}>
                  <td className="locked-months__name">{monthName(date)}</td>
                  <td>
                    {lock ? (
                      <span className="locked-label">
                        🔒 {t('lockedMonths.lockedBy', {
                          name: lock.lockedByName,
                          date: formatDayLabel(lock.lockedAtUtc.slice(0, 10))
                        })}
                      </span>
                    ) : (
                      <span className="list-view__notes">{t('lockedMonths.open')}</span>
                    )}
                  </td>
                  <td className="list-view__actions">
                    <button
                      className={lock ? "btn btn--ghost btn--sm" : "btn btn--primary btn--sm"}
                      onClick={() => toggle(year, month, date)}
                      disabled={busy === key}
                    >
                      {lock ? t('lockedMonths.unlock') : t('lockedMonths.lock')}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
