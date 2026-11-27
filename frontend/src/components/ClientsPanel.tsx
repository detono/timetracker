import { FormEvent, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { clientsApi } from "../api/clientsApi";
import { extractErrorMessage } from "../api/client";
import type { Client } from "../types";
import { RowMenu } from "./RowMenu";
import { hoursToHm } from "../utils/dateRange";

const emptyForm = { name: "", externalId: "" };

/** The company's clients: add, rename and archive them. */
export function ClientsPanel({ onChanged }: { onChanged?: () => void }) {
    const { t } = useTranslation();
    const [clients, setClients] = useState<Client[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [form, setForm] = useState(emptyForm);
    const [editing, setEditing] = useState<Client | null>(null);
    const [saving, setSaving] = useState(false);
    const [busyId, setBusyId] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            setClients(await clientsApi.getAll(true));
        } catch (err) {
            setError(extractErrorMessage(err));
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    async function afterChange() {
        await load();
        onChanged?.();
    }

    async function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setError(null);
        setSaving(true);
        try {
            const payload = {
                name: form.name.trim(),
                externalId: form.externalId.trim() === "" ? null : form.externalId.trim()
            };
            if (editing) {
                await clientsApi.update(editing.id, payload);
            } else {
                await clientsApi.create(payload);
            }
            setForm(emptyForm);
            setEditing(null);
            await afterChange();
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setSaving(false);
        }
    }

    function startEdit(client: Client) {
        setEditing(client);
        setForm({ name: client.name, externalId: client.externalId ?? "" });
        setError(null);
    }

    function cancelEdit() {
        setEditing(null);
        setForm(emptyForm);
        setError(null);
    }

    async function toggleActive(client: Client) {
        setBusyId(client.id);
        setError(null);
        try {
            await clientsApi.toggleStatus(client.id, !client.isActive);
            await afterChange();
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setBusyId(null);
        }
    }

    return (
        <>
            <div className="panel">
                <h2>{editing ? t('clients.edit') : t('clients.addNew')}</h2>
                <form className="form" onSubmit={handleSubmit}>
                    <div className="form__row">
                        <label className="form__field">
                            <span>{t('clients.name')}</span>
                            <input
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                                maxLength={100}
                                required
                            />
                        </label>
                        <label className="form__field">
                            <span>{t('clients.externalId')}</span>
                            <input
                                value={form.externalId}
                                onChange={(e) => setForm({ ...form, externalId: e.target.value })}
                                placeholder={t('projects.optional')}
                                title={t('clients.externalIdHint')}
                                maxLength={100}
                            />
                        </label>
                    </div>
                    <div className="form__actions">
                        <button className="btn btn--primary" type="submit" disabled={saving}>
                            {saving ? t('common.saving') : (editing ? t('common.saveChanges') : t('clients.create'))}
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

            {clients === null ? (
                !error && <p className="empty-state">{t('common.loading')}</p>
            ) : (
                <div className="table-scroll">
                    <table className="list-view">
                        <thead>
                            <tr>
                                <th>{t('clients.table.name')}</th>
                                <th>{t('clients.table.externalId')}</th>
                                <th>{t('clients.table.projects')}</th>
                                <th>{t('clients.table.thisMonth')}</th>
                                <th>{t('clients.table.status')}</th>
                                <th aria-label={t('clients.table.actions')} />
                            </tr>
                        </thead>
                        <tbody>
                            {clients.map((c) => (
                                <tr key={c.id}>
                                    <td>{c.name}</td>
                                    <td>{c.externalId ?? <span className="list-view__notes">—</span>}</td>
                                    <td>{c.projectCount}</td>
                                    <td>{hoursToHm(c.totalHoursThisMonth)}</td>
                                    <td>
                                        <span className={c.isActive ? "status status--active" : "status status--inactive"}>
                                            {c.isActive ? t('projects.statusActive') : t('projects.statusArchived')}
                                        </span>
                                    </td>
                                    <td className="list-view__actions">
                                        <RowMenu
                                            disabled={busyId === c.id}
                                            items={[
                                                { label: t('common.edit'), onSelect: () => startEdit(c) },
                                                {
                                                    label: c.isActive ? t('projects.archive') : t('projects.reactivate'),
                                                    onSelect: () => toggleActive(c),
                                                    danger: c.isActive
                                                }
                                            ]}
                                        />
                                    </td>
                                </tr>
                            ))}
                            {clients.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="empty-state" style={{ textAlign: "center", padding: "2rem" }}>
                                        {t('clients.none')}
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
