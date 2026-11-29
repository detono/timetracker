import { useTranslation } from "react-i18next";
import type { HoursPer } from "../types";

interface Props {
  value: HoursPer;
  /** The splits that make sense for this company; the toggle hides itself with only one. */
  options: HoursPer[];
  onChange: (value: HoursPer) => void;
}

/** Project, client or activity: what the hours on the reports are split by. */
export function HoursPerToggle({ value, options, onChange }: Props) {
  const { t } = useTranslation();
  if (options.length < 2) return null;

  return (
    <div className="view-toggle" role="group" aria-label={t('reports.hoursPer')}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          className={option === value ? "view-toggle__btn is-active" : "view-toggle__btn"}
          onClick={() => onChange(option)}
        >
          {t(`reports.per.${option}`)}
        </button>
      ))}
    </div>
  );
}
