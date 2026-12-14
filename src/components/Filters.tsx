import type { ReactNode } from "react";
import { WORK_CATEGORY_LABEL, type WorkCategory } from "../types";
import { ChevronDownIcon } from "./icons";
import { Modal } from "./Modal";
import { gigsWord } from "../lib/format";

export type SortKey = "soonest" | "urgent" | "pay";
export type FormatFilter = "any" | "offline" | "remote";
export type ResponseFilter = "any" | "none" | "yes";

export interface FilterState {
  payFrom: number | null;
  city: string;
  category: WorkCategory | "any";
  format: FormatFilter;
  response: ResponseFilter;
  noExperience: boolean;
  sameDayPay: boolean;
  showClosed: boolean;
  sort: SortKey;
}

export const DEFAULT_FILTERS: FilterState = {
  payFrom: null,
  city: "any",
  category: "any",
  format: "any",
  response: "any",
  noExperience: false,
  sameDayPay: false,
  showClosed: false,
  sort: "soonest",
};

export const SORT_LABEL: Record<SortKey, string> = {
  soonest: "Сначала ближайшие",
  urgent: "Сначала срочные",
  pay: "Сначала дорогие",
};

export function isFilterActive(filters: FilterState): boolean {
  return (
    filters.payFrom !== null ||
    filters.city !== "any" ||
    filters.category !== "any" ||
    filters.format !== "any" ||
    filters.response !== "any" ||
    filters.noExperience ||
    filters.sameDayPay ||
    filters.showClosed ||
    filters.sort !== DEFAULT_FILTERS.sort
  );
}

const FORMAT_OPTIONS: { value: FormatFilter; label: string }[] = [
  { value: "any", label: "Любой" },
  { value: "offline", label: "Офлайн" },
  { value: "remote", label: "Удалённо" },
];

const RESPONSE_OPTIONS: { value: ResponseFilter; label: string }[] = [
  { value: "any", label: "Все" },
  { value: "none", label: "Ещё не откликался" },
  { value: "yes", label: "Уже откликнулся" },
];

const PAY_CHIPS = [1000, 2000, 3000];

type PanelProps = {
  value: FilterState;
  onChange: (patch: Partial<FilterState>) => void;
  onReset: () => void;
  resultCount: number;
  closedCount: number;
  cities: string[];
};

function Fieldset({
  legend,
  children,
  hint,
}: {
  legend: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <fieldset className="border-t border-line pt-4">
      <legend className="sr-only">{legend}</legend>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">{legend}</p>
        {hint ? <p className="text-2xs text-muted">{hint}</p> : null}
      </div>
      <div className="mt-2.5">{children}</div>
    </fieldset>
  );
}

function FiltersPanel({ value, onChange, onReset, resultCount, closedCount, cities }: PanelProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">Фильтры</p>
        <button
          type="button"
          onClick={onReset}
          className="rounded-[6px] px-1 text-xs font-medium text-accent underline-offset-2 hover:underline disabled:cursor-default disabled:text-muted disabled:no-underline"
          disabled={!isFilterActive(value)}
        >
          Сбросить
        </button>
      </div>

      <Fieldset legend="Оплата от">
        <div className="relative">
          <label htmlFor="filter-pay" className="sr-only">
            Оплата от, рублей
          </label>
          <input
            id="filter-pay"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Например, 2000"
            value={value.payFrom === null ? "" : String(value.payFrom)}
            onChange={(event) => {
              const digits = event.target.value.replace(/\D/g, "").slice(0, 6);
              onChange({ payFrom: digits ? Number(digits) : null });
            }}
            className="tnum h-11 w-full rounded-tile border border-line bg-surface pl-3 pr-9 text-sm text-ink placeholder:text-muted/80 transition-colors hover:border-line-strong focus:border-accent focus:outline-none"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted">₽</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {PAY_CHIPS.map((amount) => {
            const active = value.payFrom === amount;
            return (
              <button
                key={amount}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ payFrom: active ? null : amount })}
                className={`tnum h-8 rounded-pill border px-2.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-accent bg-accent-soft text-accent-ink"
                    : "border-line bg-surface text-ink-soft hover:border-line-strong hover:bg-sunken"
                }`}
              >
                от {amount.toLocaleString("ru-RU")} ₽
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-2xs leading-snug text-muted">
          Сравниваем сумму за смену, для почасовых — 8 часов.
        </p>
      </Fieldset>

      <Fieldset legend="Город">
        <div className="relative">
          <label htmlFor="filter-city" className="sr-only">
            Фильтр по городу
          </label>
          <select
            id="filter-city"
            value={value.city}
            onChange={(event) => onChange({ city: event.target.value })}
            className="h-11 w-full appearance-none rounded-tile border border-line bg-surface pl-3 pr-9 text-sm text-ink transition-colors hover:border-line-strong focus:border-accent focus:outline-none"
          >
            <option value="any">Все города</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted">
            <ChevronDownIcon size={16} />
          </span>
        </div>
      </Fieldset>

      <Fieldset legend="Тип работ">
        <div className="relative">
          <label htmlFor="filter-category" className="sr-only">
            Фильтр по типу работ
          </label>
          <select
            id="filter-category"
            value={value.category}
            onChange={(event) => onChange({ category: event.target.value as WorkCategory | "any" })}
            className="h-11 w-full appearance-none rounded-tile border border-line bg-surface pl-3 pr-9 text-sm text-ink transition-colors hover:border-line-strong focus:border-accent focus:outline-none"
          >
            <option value="any">Все типы</option>
            {(Object.entries(WORK_CATEGORY_LABEL) as [WorkCategory, string][]).map(([category, label]) => (
              <option key={category} value={category}>{label}</option>
            ))}
          </select>
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted">
            <ChevronDownIcon size={16} />
          </span>
        </div>
      </Fieldset>

      <Fieldset legend="Формат">
        <div className="grid grid-cols-3 gap-1 rounded-tile bg-sunken p-1">
          {FORMAT_OPTIONS.map((option) => {
            const active = value.format === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ format: option.value })}
                className={`h-9 rounded-[7px] text-xs font-medium transition-colors ${
                  active ? "bg-surface text-ink shadow-raise" : "text-muted hover:text-ink"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </Fieldset>

      <Fieldset legend="Мои отклики">
        <div className="grid gap-1 rounded-tile bg-sunken p-1">
          {RESPONSE_OPTIONS.map((option) => {
            const active = value.response === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ response: option.value })}
                className={`h-9 rounded-[7px] px-2 text-xs font-medium transition-colors ${
                  active ? "bg-surface text-ink shadow-raise" : "text-muted hover:text-ink"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </Fieldset>

      <Fieldset legend="Условия">
        <div className="space-y-0.5">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[7px] text-sm text-ink-soft hover:text-ink">
            <input
              type="checkbox"
              checked={value.noExperience}
              onChange={(event) => onChange({ noExperience: event.target.checked })}
              className="h-[18px] w-[18px] shrink-0 accent-[var(--color-accent)]"
            />
            Без опыта
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[7px] text-sm text-ink-soft hover:text-ink">
            <input
              type="checkbox"
              checked={value.sameDayPay}
              onChange={(event) => onChange({ sameDayPay: event.target.checked })}
              className="h-[18px] w-[18px] shrink-0 accent-[var(--color-accent)]"
            />
            Оплата в тот же день
          </label>
        </div>
      </Fieldset>

      <Fieldset legend="Набор" hint={closedCount ? `закрыто ${closedCount}` : "закрытых нет"}>
        <label
          className={`flex min-h-11 cursor-pointer items-start gap-2.5 rounded-[7px] text-sm ${
            closedCount ? "text-ink-soft hover:text-ink" : "cursor-default text-muted"
          }`}
        >
          <input
            type="checkbox"
            checked={value.showClosed}
            disabled={!closedCount}
            onChange={(event) => onChange({ showClosed: event.target.checked })}
            className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[var(--color-accent)] disabled:cursor-default"
          />
          <span>
            Показывать закрытые подработки
            <span className="mt-0.5 block text-2xs leading-snug text-muted">
              {closedCount
                ? "Закрытые наборы скрыты, кроме тех, на которые вы откликнулись."
                : "Набор ещё нигде не закрыт."}
            </span>
          </span>
        </label>
      </Fieldset>

      <Fieldset legend="Сортировка">
        <div className="relative">
          <label htmlFor="filter-sort" className="sr-only">
            Сортировка
          </label>
          <select
            id="filter-sort"
            value={value.sort}
            onChange={(event) => onChange({ sort: event.target.value as SortKey })}
            className="h-11 w-full appearance-none rounded-tile border border-line bg-surface pl-3 pr-9 text-sm text-ink transition-colors hover:border-line-strong focus:border-accent focus:outline-none"
          >
            {(Object.keys(SORT_LABEL) as SortKey[]).map((key) => (
              <option key={key} value={key}>
                {SORT_LABEL[key]}
              </option>
            ))}
          </select>
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted">
            <ChevronDownIcon size={16} />
          </span>
        </div>
      </Fieldset>

      <p className="border-t border-line pt-4 text-xs leading-relaxed text-muted">
        Найдено: <span className="tnum font-semibold text-ink">{resultCount}</span> {gigsWord(resultCount)}
      </p>
    </div>
  );
}

type FiltersProps = PanelProps & {
  variant: "aside" | "sheet";
  open?: boolean;
  onClose?: () => void;
};

export function Filters({ variant, open = false, onClose, ...panel }: FiltersProps) {
  if (variant === "aside") {
    return (
      <aside className="hidden lg:block" aria-label="Фильтры подработок">
        <div className="sticky top-[124px] rounded-tile border border-line bg-surface p-4 shadow-raise">
          <FiltersPanel {...panel} />
        </div>
      </aside>
    );
  }

  if (!open) return null;

  return (
    <Modal
      title="Фильтры"
      eyebrow="Настройте выдачу"
      onClose={onClose ?? (() => undefined)}
      size="md"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="h-11 w-full rounded-tile bg-accent text-sm font-semibold text-white transition-colors hover:bg-accent-hover active:bg-accent-ink"
        >
          Показать подработки
        </button>
      }
    >
      <FiltersPanel {...panel} />
    </Modal>
  );
}
