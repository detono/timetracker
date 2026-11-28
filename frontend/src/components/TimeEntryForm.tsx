import { FormEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Activity, HourType, TimeEntry, Project, WorkSchedule } from "../types";
import { localToday } from "../utils/hoursOverview";
import { scheduledTimes } from "../utils/workSchedule";
import { proposeTimes, type LoggedTimes } from "../utils/proposeTimes";
import { extractErrorMessage } from "../api/client";
import { isInLockedMonth } from "../utils/lockedMonths";
import { formatCoordinates, GeolocationError, getCurrentPosition, reverseGeocode } from "../utils/geolocation";

export interface TimeEntryFormValues {
  hourTypeId: string;
  projectId: string; // Added this
  /** "" for no activity. */
  activityId: string;
  workDate: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  notes: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
}

interface Props {
  initial?: TimeEntry;
  /** An entry to log again: a new entry with its details and times, today unless you pick a date. */
  copyOf?: TimeEntry;
  hourTypes: HourType[];
  projects: Project[]; // Added this
  /** The company's active activities. Without any, the form has no activity field. */
  activities?: Activity[];
  onSubmit: (values: TimeEntryFormValues) => Promise<void>;
  onCancel?: () => void;
  /** Month keys ("2026-09") that are locked: hours can't be logged there. */
  lockedMonths?: Set<string>;
  /** Your work schedule: new entries start with that day's hours instead of 9 to 5. */
  schedule?: WorkSchedule | null;
  /** Your hours already logged, so a new entry starts in the first free gap of its day. */
  loggedEntries?: (LoggedTimes & { workDate: string })[];
}

const FALLBACK_TIMES = { startTime: "09:00", endTime: "17:00", breakMinutes: 30 };
// One shared empty list: a new [] on every render would re-run the effect below forever.
const NOTHING_LOGGED: (LoggedTimes & { workDate: string })[] = [];

export function TimeEntryForm({
  initial, copyOf, hourTypes, projects, activities = [], onSubmit, onCancel, lockedMonths, schedule, loggedEntries = NOTHING_LOGGED
}: Props) {
  const { t, i18n } = useTranslation();
  const currentLang = i18n.language.split('-')[0];

  const defaultHourType = hourTypes.find(t => t.isDefault) || hourTypes[0];

  // Today in your own time zone (not UTC, which is still "yesterday" just after midnight).
  const today = localToday();
  // The first free gap of the day: the workday from the schedule (9 to 5 without one), after what's logged.
  const propose = (workDate: string) => {
    const logged = loggedEntries.filter((e) => e.workDate === workDate);
    const workday = scheduledTimes(schedule, workDate);
    // On a day off with nothing logged, there's nothing to go by: keep what the form has.
    if (!workday && logged.length === 0) return null;
    return proposeTimes(workday ?? FALLBACK_TIMES, logged);
  };
  const proposed = propose(today) ?? FALLBACK_TIMES;
  // A copy only keeps what can still be picked: a project you were taken off, or an archived
  // activity or hour type, is left for you to choose again.
  const copied = copyOf && {
    hourTypeId: hourTypes.some((h) => h.id === copyOf.hourTypeId) ? copyOf.hourTypeId : undefined,
    projectId: copyOf.projectId && projects.some((p) => p.id === copyOf.projectId) ? copyOf.projectId : "",
    activityId: copyOf.activityId && activities.some((a) => a.id === copyOf.activityId) ? copyOf.activityId : ""
  };
  const source = initial ?? copyOf;
  const [values, setValues] = useState<TimeEntryFormValues>({
    hourTypeId: initial?.hourTypeId ?? copied?.hourTypeId ?? defaultHourType?.id ?? "",
    projectId: initial?.projectId ?? copied?.projectId ?? "", // Added this
    activityId: initial?.activityId ?? copied?.activityId ?? "",
    workDate: initial?.workDate ?? today,
    startTime: source?.startTime.slice(0, 5) ?? proposed.startTime,
    endTime: source?.endTime.slice(0, 5) ?? proposed.endTime,
    breakMinutes: source?.breakMinutes ?? proposed.breakMinutes,
    notes: source?.notes ?? "",
    location: source?.location ?? "",
    latitude: source?.latitude ?? null,
    longitude: source?.longitude ?? null
  });
  // A new entry follows the free time of its date until you change the times yourself;
  // an existing or copied entry keeps its own times.
  const timesEdited = useRef(!!initial || !!copyOf);
  const followSchedule = (workDate: string) => {
    if (timesEdited.current) return;
    const times = propose(workDate);
    if (times) setValues((v) => ({ ...v, ...times }));
  };

  // The schedule and the logged hours may arrive after the form opened.
  useEffect(() => {
    followSchedule(values.workDate);
    // Only when those change; date changes are handled where they happen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schedule, loggedEntries]);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  async function handleUseMyLocation() {
    setLocationError(null);
    setLocating(true);
    try {
      const coords = await getCurrentPosition();
      const address = await reverseGeocode(coords, currentLang);
      setValues((v) => ({ ...v, location: address ?? formatCoordinates(coords), ...coords }));
    } catch (err) {
      const code = err instanceof GeolocationError ? err.code : "unavailable";
      setLocationError(t(`timeEntryForm.locationError.${code}`));
    } finally {
      setLocating(false);
    }
  }

  const dateLocked = !!lockedMonths && isInLockedMonth(lockedMonths, values.workDate);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(values);
    } catch (err) {
      setError(extractErrorMessage(err) || t('timeEntryForm.errorSave'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="form form--entry" onSubmit={handleSubmit}>
      <div className="form__row">
        <label className="form__field">
          <span>{t('timeEntryForm.type')}</span>
          <select
            value={values.hourTypeId}
            onChange={(e) => setValues({ ...values, hourTypeId: e.target.value })}
            required
          >
            {hourTypes.length === 0 && <option value="">{t('timeEntryForm.noHourTypes')}</option>}
            {hourTypes.map((type) => {
              const displayName = type.localizedNames?.[currentLang] || type.localizedNames?.['en'] || 'Unknown';
              return (
                <option key={type.id} value={type.id}>
                  {displayName}
                </option>
              );
            })}
          </select>
        </label>

        {/* NEW PROJECT DROPDOWN */}
        <label className="form__field">
          <span>{t('timeEntryForm.project')}</span>
          <select
            value={values.projectId}
            onChange={(e) => setValues({ ...values, projectId: e.target.value })}
          >
            <option value="">{t('timeEntryForm.noProject')}</option>
            {/* Keep an entry's project when it's archived or you were taken off it since. */}
            {initial?.projectId && !projects.some((p) => p.id === initial.projectId) && (
              <option value={initial.projectId}>{initial.projectName ?? "—"}</option>
            )}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>

        {(activities.length > 0 || initial?.activityId) && (
          <label className="form__field">
            <span>{t('timeEntryForm.activity')}</span>
            <select
              value={values.activityId}
              onChange={(e) => setValues({ ...values, activityId: e.target.value })}
            >
              <option value="">{t('timeEntryForm.noActivity')}</option>
              {/* Keep an entry's activity when it's been archived since. */}
              {initial?.activityId && !activities.some((a) => a.id === initial.activityId) && (
                <option value={initial.activityId}>{initial.activityName ?? "—"}</option>
              )}
              {activities.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="form__field">
          <span>{t('timeEntryForm.date')}</span>
          <input
            type="date"
            value={values.workDate}
            onChange={(e) => {
              setValues({ ...values, workDate: e.target.value });
              followSchedule(e.target.value);
            }}
            required
          />
        </label>
        <label className="form__field">
          <span>{t('timeEntryForm.start')}</span>
          <input
            type="time"
            value={values.startTime}
            onChange={(e) => {
              timesEdited.current = true;
              setValues({ ...values, startTime: e.target.value });
            }}
            required
          />
        </label>
        <label className="form__field">
          <span>{t('timeEntryForm.end')}</span>
          <input
            type="time"
            value={values.endTime}
            onChange={(e) => {
              timesEdited.current = true;
              setValues({ ...values, endTime: e.target.value });
            }}
            required
          />
        </label>
        <label className="form__field form__field--narrow">
          <span>{t('timeEntryForm.break')}</span>
          <input
            type="number"
            min={0}
            value={values.breakMinutes}
            onChange={(e) => {
              timesEdited.current = true;
              setValues({ ...values, breakMinutes: Number(e.target.value) });
            }}
          />
        </label>
      </div>

      <label className="form__field">
        <span>{t('timeEntryForm.notes')}</span>
        <input
          type="text"
          value={values.notes}
          onChange={(e) => setValues({ ...values, notes: e.target.value })}
          placeholder={t('timeEntryForm.notesPlaceholder')}
        />
      </label>

      <label className="form__field">
        <span>{t('timeEntryForm.location')}</span>
        <div className="form__input-group">
          <input
            type="text"
            maxLength={500}
            value={values.location}
            // Typing a different place means the stored GPS coordinates no longer apply.
            onChange={(e) => setValues({ ...values, location: e.target.value, latitude: null, longitude: null })}
            placeholder={t('timeEntryForm.locationPlaceholder')}
          />
          <button type="button" className="btn btn--ghost" onClick={handleUseMyLocation} disabled={locating}>
            {locating ? t('timeEntryForm.locating') : t('timeEntryForm.useMyLocation')}
          </button>
        </div>
      </label>
      {locationError && <p className="form__error">{locationError}</p>}

      {dateLocked && <p className="form__error">{t('lockedMonths.dateLocked')}</p>}
      {error && <p className="form__error">{error}</p>}

      <div className="form__actions">
        <button type="submit" className="btn btn--primary" disabled={submitting || !values.hourTypeId || dateLocked}>
          {submitting ? t('common.saving') : initial ? t('timeEntryForm.saveChanges') : t('timeEntryForm.logHoursBtn')}
        </button>
        {onCancel && (
          <button type="button" className="btn btn--ghost" onClick={onCancel}>
            {t('common.cancel')}
          </button>
        )}
      </div>
    </form>
  );
}