import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useOutletContext } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import {
  createTimeEntry,
  deleteTimeEntry,
  getMyTimeEntries,
  updateTimeEntry
} from "../api/timeEntriesApi";
import { getHourTypes } from "../api/hourTypesApi";
import { getLockedMonths } from "../api/lockedMonthsApi";
import { getWorkSchedule } from "../api/leaveApi";
import { getMyHoursOverview } from "../api/hoursOverviewApi";
import { localToday } from "../utils/hoursOverview";
import { isInLockedMonth, lockedMonthKeys } from "../utils/lockedMonths";
import { usePublicHolidays } from "../utils/publicHolidays";
import { projectsApi } from "../api/projectsApi"; // <-- 1. Added this import
import { activitiesApi } from "../api/activitiesApi";
import { extractErrorMessage } from "../api/client";
import { ViewToggle, type ViewMode } from "../components/ViewToggle";
import { ListView } from "../components/ListView";
import { PlanBoard } from "../components/PlanBoard";
import { HoursOverviewCards } from "../components/HoursOverviewCards";
import { TimeEntryForm, type TimeEntryFormValues } from "../components/TimeEntryForm";
import { WeekNavigator } from "../components/WeekNavigator";
import { useConfirm } from "../components/ConfirmDialog";
import { getWeekRange, hoursToHm } from "../utils/dateRange";
import type { Activity, HourType, Project, TimeEntry, WorkSchedule } from "../types";
import type { ShellContext } from "../utils/leave";

export function DashboardPage() {
  const { t } = useTranslation();
  const { confirm } = useConfirm();
  const { user } = useAuth();
  const [anchorDate, setAnchorDate] = useState(new Date());
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [hourTypes, setHourTypes] = useState<HourType[]>([]);
  const [view, setView] = useState<ViewMode>("list");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<TimeEntry | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [lockedMonths, setLockedMonths] = useState<Set<string>>(new Set());
  const { pendingLeaveCount } = useOutletContext<ShellContext>();
  // Your work schedule, so new hours start with your usual times.
  const [schedule, setSchedule] = useState<WorkSchedule | null>(null);
  // Whether your hours are compared with that schedule, so the planboard only shows the
  // difference with it when they are.
  const [tracksHours, setTracksHours] = useState(false);
  useEffect(() => {
    if (!user?.userId) return;
    getWorkSchedule(user.userId)
      .then(setSchedule)
      .catch(() => setSchedule(null));
    getMyHoursOverview(localToday())
      .then((overview) => setTracksHours(overview.tracksHours))
      .catch(() => setTracksHours(false));
  }, [user?.userId]);
  // Bumped after every reload of the entries, so the overview reflects new hours.
  const [overviewKey, setOverviewKey] = useState(0);

  const { from, to, days } = getWeekRange(anchorDate);
  const holidays = usePublicHolidays(from, to);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // 2. Added projectsApi.getAll(false) to fetch active projects alongside the other data
      const [entriesData, hourTypesData, projectsData, lockedData, activitiesData] = await Promise.all([
        getMyTimeEntries(user?.userId, from, to),
        getHourTypes(),
        projectsApi.getAll(false),
        getLockedMonths(),
        activitiesApi.getAll()
      ]);
      setActivities(activitiesData);
      setLockedMonths(lockedMonthKeys(lockedData));
      setEntries(entriesData);
      setHourTypes(hourTypesData);
      // Employers get every project; only offer the ones you may log on.
      setProjects(projectsData.filter((p) => p.canLog));
      setOverviewKey((k) => k + 1);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user?.userId, from, to]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  async function handleCreate(values: TimeEntryFormValues) {
    await createTimeEntry({
      hourTypeId: values.hourTypeId,
      // 3. Map the empty string to null for the database
      projectId: values.projectId?.trim() === "" ? null : values.projectId,
      workDate: values.workDate,
      startTime: values.startTime,
      endTime: values.endTime,
      breakMinutes: values.breakMinutes,
      notes: values.notes || null,
      location: values.location.trim() || null,
      latitude: values.latitude,
      longitude: values.longitude,
      activityId: values.activityId || null
    });
    setShowForm(false);
    await loadEntries();
  }

  async function handleUpdate(values: TimeEntryFormValues) {
    if (!editing) return;
    await updateTimeEntry(editing.id, {
      hourTypeId: values.hourTypeId,
      // 3. Map the empty string to null for the database
      projectId: values.projectId?.trim() === "" ? null : values.projectId,
      workDate: values.workDate,
      startTime: values.startTime,
      endTime: values.endTime,
      breakMinutes: values.breakMinutes,
      notes: values.notes || null,
      location: values.location.trim() || null,
      latitude: values.latitude,
      longitude: values.longitude,
      activityId: values.activityId || null
    });
    setEditing(null);
    await loadEntries();
  }

  async function handleDelete(entry: TimeEntry) {
    const confirmed = await confirm({
      title: t('dashboard.confirmDeleteTitle'),
      message: t('dashboard.confirmDelete'),
      confirmLabel: t('common.delete'),
      tone: "danger"
    });
    if (!confirmed) return;
    await deleteTimeEntry(entry.id);
    await loadEntries();
  }

  const leaveHourTypeIds = useMemo(() => new Set(hourTypes.filter((h) => h.isLeave).map((h) => h.id)), [hourTypes]);
  const isLocked = (entry: TimeEntry) => isInLockedMonth(lockedMonths, entry.workDate);

  const totalHours = entries.reduce((sum, e) => sum + e.durationHours, 0);

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1>{t('dashboard.title')}</h1>
          <p className="page__subtitle">
            {t('dashboard.weekTotal')} <strong>{hoursToHm(totalHours)}</strong>
          </p>
        </div>
        <div className="page__header-actions">
          <ViewToggle value={view} onChange={setView} />
          <button className="btn btn--primary" onClick={() => setShowForm(true)}>
            {t('dashboard.logHoursBtn')}
          </button>
        </div>
      </div>

      {pendingLeaveCount > 0 && (
        <div className="notice" role="status">
          <span>{t('leave.pendingBanner', { count: pendingLeaveCount })}</span>
          <Link to="/leave" className="btn btn--primary btn--sm">
            {t('leave.reviewNow')}
          </Link>
        </div>
      )}

      <HoursOverviewCards reloadKey={overviewKey} />

      <WeekNavigator anchorDate={anchorDate} onChange={setAnchorDate} from={from} to={to} />

      {(showForm || editing) && (
        <div className="panel">
          <h2>{editing ? t('dashboard.editEntry') : t('dashboard.logNewHours')}</h2>
          <TimeEntryForm
            projects={projects}
            activities={activities}
            initial={editing ?? undefined}
            hourTypes={hourTypes}
            lockedMonths={lockedMonths}
            schedule={schedule}
            loggedEntries={entries}
            onSubmit={editing ? handleUpdate : handleCreate}
            onCancel={() => {
              setShowForm(false);
              setEditing(null);
            }}
          />
        </div>
      )}

      {error && <p className="form__error">{error}</p>}

      {loading ? (
        <p className="empty-state">{t('common.loading')}</p>
      ) : view === "list" ? (
        <ListView entries={entries} onEdit={setEditing} onDelete={handleDelete} isLocked={isLocked} />
      ) : (
        <PlanBoard
          days={days}
          entries={entries}
          onEdit={setEditing}
          isLocked={isLocked}
          holidays={holidays}
          schedules={tracksHours && schedule && user ? { [user.userId]: schedule } : undefined}
          leaveHourTypeIds={leaveHourTypeIds}
        />
      )}
    </div>
  );
}