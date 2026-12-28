import { isFutureMonthForYear, monthOptions, yearOptions } from "./ProfileSectionDateUtils";
import { useTranslation } from "react-i18next";

type ProfileYearMonthRangeFieldsProps = {
  startLabel: string;
  endLabel: string;
  currentLabel: string;
  currentChecked: boolean;
  startMonth: string;
  startYear: string;
  endMonth: string;
  endYear: string;
  onStartMonthChange: (value: string) => void;
  onStartYearChange: (value: string) => void;
  onEndMonthChange: (value: string) => void;
  onEndYearChange: (value: string) => void;
  onCurrentChange: (checked: boolean) => void;
};

export function ProfileYearMonthRangeFields({
  startLabel,
  endLabel,
  currentLabel,
  currentChecked,
  startMonth,
  startYear,
  endMonth,
  endYear,
  onStartMonthChange,
  onStartYearChange,
  onEndMonthChange,
  onEndYearChange,
  onCurrentChange,
}: ProfileYearMonthRangeFieldsProps) {
  const { t } = useTranslation("profile");

  return (
    <>
      <label className="sophium-field sm:col-span-1">
        {startLabel}
        <div className="grid grid-cols-2 gap-2">
          <select
            value={startMonth}
            onChange={(event) => onStartMonthChange(event.target.value)}
            className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-scale-2 text-[var(--text-primary)]"
          >
            <option value="">{t("common.month")}</option>
            {monthOptions.map((month) => (
              <option
                key={month.value}
                value={month.value}
                disabled={isFutureMonthForYear(month.value, startYear)}
              >
                {t(`months.${month.value}`)}
              </option>
            ))}
          </select>

          <select
            value={startYear}
            onChange={(event) => onStartYearChange(event.target.value)}
            className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-scale-2 text-[var(--text-primary)]"
          >
            <option value="">{t("common.year")}</option>
            {yearOptions.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>
      </label>

      {!currentChecked ? (
        <label className="sophium-field sm:col-span-1">
          {endLabel}
          <div className="grid grid-cols-2 gap-2">
            <select
              value={endMonth}
              onChange={(event) => onEndMonthChange(event.target.value)}
              className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-scale-2 text-[var(--text-primary)]"
            >
              <option value="">{t("common.month")}</option>
              {monthOptions.map((month) => (
                <option
                  key={month.value}
                  value={month.value}
                  disabled={isFutureMonthForYear(month.value, endYear)}
                >
                  {t(`months.${month.value}`)}
                </option>
              ))}
            </select>

            <select
              value={endYear}
              onChange={(event) => onEndYearChange(event.target.value)}
              className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-scale-2 text-[var(--text-primary)]"
            >
              <option value="">{t("common.year")}</option>
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
        </label>
      ) : null}

      <label className="sm:col-span-2 inline-flex items-center gap-2 text-scale-2 font-medium text-[var(--text-secondary)]">
        <input
          type="checkbox"
          checked={currentChecked}
          onChange={(event) => onCurrentChange(event.target.checked)}
          className="h-4 w-4 rounded border-[var(--line)] text-[var(--brand-700)] focus:ring-[var(--brand-700)]"
        />
        {currentLabel}
      </label>
    </>
  );
}