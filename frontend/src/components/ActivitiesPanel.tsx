import { FormEvent, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { activitiesApi } from "../api/activitiesApi";
import { extractErrorMessage } from "../api/client";
import type { Activity } from "../types";
import { RowMenu } from "./RowMenu";

/** The company's activities: add, rename and archive them. */
export function ActivitiesPanel() {
    const { t } = useTranslation();
    const [activities, setActivities] = useState<Activity[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [name, setName] = useState("");
    const [editing, setEditing] = useState<Activity | null>(null);
    const [saving, setSaving] = useState(false);
    const [busyId, setBusyId] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            setActivities(await activitiesApi.getAll(true));
        } catch (err) {
            setError(extractErrorMessage(err));
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setError(null);
        setSaving(true);
        try {
            if (editing) {
                await activitiesApi.rename(editing.id, name.trim());
            } else {
                await activitiesApi.create(name.trim());
            }
            setName("");
            setEditing(null);
            await load();
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setSaving(false);
        }
    }

    function startEdit(activity: Activity) {
        setEditing(activity);
        setName(activity.name);
        setError(null);
    }

    function cancelEdit() {
        setEditing(null);
        setName("");
        setError(null);
    }

    async function toggleActive(activity: Activity) {
        setBusyId(activity.id);
        setError(null);
        try {
            await activitiesApi.toggleStatus(activity.id, !activity.isActive);
            await load();
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setBusyId(null);
        }
    }

    return (
        <>
            <div className="panel">
                <h2>{editing ? t('activities.edit') : t('activities.addNew')}</h2>
                <p className="page__subtitle">{t('activities.explainer')}</p>
                <form className="form" onSubmit={handleSubmit}>
                    <div className="form__row">
                        <label className="form__field">
                            <span>{t('activities.name')}</span>
                            <input
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder={t('activities.namePlaceholder')}
                                maxLength={100}
                                required
                            />
                        </label>
                    </div>
                    <div className="form__actions">
                        <button className="btn btn--primary" type="submit" disabled={saving}>
                            {saving ? t('common.saving') : (editing ? t('common.saveChanges') : t('activities.create'))}
                        </button>
                        {editing && (
                            <button type="button" className="btn btn--ghost" onClick={cancelEdit} disabled={saving}>
                                {t('common.cancel')}
                            </button>
                        )}
                    </div>
                </form>
            </div>

            {error && <p className="form__error">{error}</p>}

            {activities === null ? (
                !error && <p className="empty-state">{t('common.loading')}</p>
            ) : (
                <div className="table-scroll">
                    <table className="list-view">
                        <thead>
                            <tr>
                                <th>{t('activities.table.name')}</th>
                                <th>{t('activities.table.status')}</th>
                                <th aria-label={t('activities.table.actions')} />
                            </tr>
                        </thead>
                        <tbody>
                            {activities.map((a) => (
                                <tr key={a.id}>
                                    <td>{a.name}</td>
                                    <td>
                                        <span className={a.isActive ? "status status--active" : "status status--inactive"}>
                                            {a.isActive ? t('projects.statusActive') : t('projects.statusArchived')}
                                        </span>
                                    </td>
                                    <td className="list-view__actions">
                                        <RowMenu
                                            disabled={busyId === a.id}
                                            items={[
                                                { label: t('common.edit'), onSelect: () => startEdit(a) },
                                                {
                                                    label: a.isActive ? t('projects.archive') : t('projects.reactivate'),
                                                    onSelect: () => toggleActive(a),
                                                    danger: a.isActive
                                                }
                                            ]}
                                        />
                                    </td>
                                </tr>
                            ))}
                            {activities.length === 0 && (
                                <tr>
                                    <td colSpan={3} className="empty-state" style={{ textAlign: "center", padding: "2rem" }}>
                                        {t('activities.none')}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}
        </>
    );
}
