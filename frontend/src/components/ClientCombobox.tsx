import { KeyboardEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Client } from "../types";
import { normalizeClientName as normalize } from "../utils/clients";

interface Props {
    id?: string;
    value: string;
    clients: Client[];
    onChange: (value: string) => void;
    placeholder?: string;
}

type Option = { key: string; label: string; value: string; isNew: boolean };

/**
 * A text field that suggests existing clients while you type, so "Thovelko" isn't added a
 * second time as "thovelko bv". A name that matches none can still be kept: the API adds
 * that client when the project is saved.
 */
export function ClientCombobox({ id, value, clients, onChange, placeholder }: Props) {
    const { t } = useTranslation();
    const listId = useId();
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);

    const query = normalize(value);
    const options: Option[] = clients
        .filter((c) => c.isActive && normalize(c.name).includes(query))
        .map((c) => ({ key: c.id, label: c.name, value: c.name, isNew: false }));
    if (query !== "" && !options.some((o) => normalize(o.value) === query)) {
        options.push({ key: "new", label: t('projects.createClient', { name: value.trim() }), value: value.trim(), isNew: true });
    }

    const expanded = open && options.length > 0;
    const optionId = (index: number) => `${listId}-option-${index}`;

    function pick(option: Option) {
        onChange(option.value);
        setOpen(false);
        setActive(-1);
    }

    function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!expanded) {
                setOpen(true);
                return;
            }
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((i) => (i + step + options.length) % options.length);
        } else if (e.key === "Enter" && expanded && active >= 0) {
            e.preventDefault();
            pick(options[active]);
        } else if (e.key === "Escape" && expanded) {
            e.preventDefault();
            setOpen(false);
            setActive(-1);
        }
    }

    return (
        <div className="combobox">
            <input
                id={id}
                role="combobox"
                aria-expanded={expanded}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
                autoComplete="off"
                value={value}
                placeholder={placeholder}
                maxLength={100}
                onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }}
                onFocus={() => setOpen(true)}
                onBlur={() => setOpen(false)}
                onKeyDown={onKeyDown}
            />
            {expanded && (
                <ul id={listId} role="listbox" className="combobox__list">
                    {options.map((o, i) => (
                        <li
                            key={o.key}
                            id={optionId(i)}
                            role="option"
                            aria-selected={i === active}
                            className={[
                                "combobox__option",
                                o.isNew ? "combobox__option--new" : "",
                                i === active ? "is-active" : ""
                            ].filter(Boolean).join(" ")}
                            // mousedown, not click: picking must happen before the input's blur closes the list.
                            onMouseDown={(e) => { e.preventDefault(); pick(o); }}
                        >
                            {o.label}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
