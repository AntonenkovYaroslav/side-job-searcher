import { useEffect, useState, type FormEvent } from "react";
import { WORK_CATEGORY_LABEL, type PayType, type WorkCategory, type WorkFormat } from "../types";
import { ApiError, api, type CreateGigInput } from "../lib/api";
import { Modal } from "./Modal";
import { PlusIcon } from "./icons";

type CreateGigModalProps = {
  onClose: () => void;
  onCreate: (input: CreateGigInput) => Promise<void>;
};

interface FormState {
  title: string;
  pay: string;
  payType: PayType;
  category: WorkCategory;
  format: WorkFormat;
  place: string;
  area: string;
  city: string;
  peopleNeeded: string;
  paymentTerms: string;
  transportConditions: string;
  accessConditions: string;
  date: string;
  start: string;
  end: string;
  description: string;
  contact: string;
  urgent: boolean;
  noExperience: boolean;
  sameDayPay: boolean;
  autoCloseOnReply: boolean;
}

const EMPTY: FormState = {
  title: "",
  pay: "",
  payType: "shift",
  category: "other",
  format: "offline",
  place: "",
  area: "",
  city: "Калининград",
  peopleNeeded: "1",
  paymentTerms: "",
  transportConditions: "",
  accessConditions: "",
  date: dateInputValue(new Date()),
  start: "",
  end: "",
  description: "",
  contact: "",
  urgent: false,
  noExperience: true,
  sameDayPay: true,
  autoCloseOnReply: false,
};

type Errors = Partial<Record<
  "title" | "pay" | "category" | "place" | "area" | "city" | "peopleNeeded" | "date" | "start" | "end" |
  "paymentTerms" | "transportConditions" | "accessConditions" | "description",
  string
>>;

const MAX_SCHEDULE_DAYS = 30;

function dateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateOffsetValue(offset: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return dateInputValue(date);
}

function formatScheduleDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

const PAY_TYPES: { value: PayType; label: string }[] = [
  { value: "shift", label: "За смену" },
  { value: "hour", label: "За час" },
  { value: "task", label: "За задачу" },
];

const CATEGORIES = Object.entries(WORK_CATEGORY_LABEL) as [WorkCategory, string][];

function fieldClass(hasError: boolean): string {
  return `h-11 w-full rounded-tile border bg-surface px-3 text-sm text-ink placeholder:text-muted/80 focus:outline-none ${
    hasError ? "border-danger focus:border-danger" : "border-line hover:border-line-strong focus:border-accent"
  }`;
}

function ErrorText({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} role="alert" className="mt-1 text-xs text-danger">
      {children}
    </p>
  );
}

export function CreateGigModal({ onClose, onCreate }: CreateGigModalProps) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<Awaited<ReturnType<typeof api.suggestLocations>>["suggestions"]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);

  useEffect(() => {
    const query = form.place.trim();
    if (form.format !== "offline" || query.length < 3) {
      setSuggestions([]);
      setSuggestionsOpen(false);
      setSuggestionsLoading(false);
      setSuggestionsError(null);
      return;
    }

    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      setSuggestionsLoading(true);
      setSuggestionsError(null);
      void api
        .suggestLocations(query, form.city.trim(), controller.signal)
        .then((result) => {
          if (!active) return;
          setSuggestions(result.suggestions);
          setSuggestionsOpen(result.suggestions.length > 0);
          setActiveSuggestion(-1);
        })
        .catch((error: unknown) => {
          if (!active) return;
          setSuggestions([]);
          setSuggestionsOpen(false);
          setSuggestionsError(error instanceof Error ? error.message : "Не удалось загрузить подсказки.");
        })
        .finally(() => {
          if (active) setSuggestionsLoading(false);
        });
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [form.city, form.format, form.place]);

  function patch(next: Partial<FormState>) {
    setForm((prev) => ({ ...prev, ...next }));
  }

  function clearError(key: keyof Errors) {
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  }

  function chooseSuggestion(suggestion: (typeof suggestions)[number]) {
    patch({
      place: suggestion.place || suggestion.label,
      area: suggestion.area,
      city: suggestion.city || form.city,
    });
    clearError("place");
    setSuggestionsOpen(false);
    setSuggestionsError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const next: Errors = {};
    const title = form.title.trim();
    const pay = Number(form.pay);
    const place = form.place.trim();
    const area = form.area.trim();
    const peopleNeeded = Number(form.peopleNeeded);
    const description = form.description.trim();
    const start = form.start;
    const end = form.end;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const selectedDate = new Date(`${form.date}T00:00:00`);
    const dayOffset = Math.round(
      (Date.UTC(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate()) -
        Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) /
        (24 * 60 * 60 * 1000),
    );

    if (title.length < 5) next.title = "Название от 5 символов: что именно нужно сделать.";
    if (!Number.isFinite(pay) || pay < 100) next.pay = "Укажите сумму от 100 ₽.";
    if (form.format === "offline" && place.length < 2) next.place = "Укажите район и город.";
    if (!Number.isInteger(peopleNeeded) || peopleNeeded < 1 || peopleNeeded > 100) {
      next.peopleNeeded = "Количество людей от 1 до 100.";
    }
    if (Number.isNaN(selectedDate.getTime()) || dayOffset < 0 || dayOffset > MAX_SCHEDULE_DAYS) {
      next.date = "Выберите дату от сегодня до 30 дней вперёд.";
    }
    if (!start) next.start = "Укажите время начала.";
    if (!end) next.end = "Укажите время окончания.";
    if (description.length < 40) next.description = "Опишите задачу подробнее — минимум 40 символов.";

    setErrors(next);
    if (Object.keys(next).length > 0) {
      const firstKey = Object.keys(next)[0];
      const field = document.getElementById(`create-${firstKey}`);
      field?.scrollIntoView({ block: "center", behavior: "smooth" });
      field?.focus({ preventScroll: true });
      return;
    }

    const tags = [
      form.format === "remote" ? "Удалённо" : place,
      form.noExperience ? "Без опыта" : "Нужен опыт",
      form.sameDayPay ? "Оплата в день смены" : "Оплата по договору",
    ];

    setBusy(true);
    setFormError(null);
    try {
      await onCreate({
        title,
        pay: Math.round(pay),
        payType: form.payType,
        category: form.category,
        format: form.format,
        place: form.format === "remote" ? "Удалённо" : place,
        area,
        city: form.city.trim() || "Калининград",
        workersNeeded: peopleNeeded,
        paymentTerms: form.paymentTerms.trim(),
        transportConditions: form.transportConditions.trim(),
        accessConditions: form.accessConditions.trim(),
        date: form.date,
        start,
        end,
        schedule: `${formatScheduleDate(form.date)}, ${start}–${end}. Подробности уточняйте в переписке.`,
        summary: description.length > 140 ? `${description.slice(0, 137).trimEnd()}…` : description,
        description,
        tags,
        urgent: form.urgent,
        noExperience: form.noExperience,
        sameDayPay: form.sameDayPay,
        autoCloseOnReply: form.autoCloseOnReply,
        contactPhone: form.contact.trim(),
      });
    } catch (error) {
      if (error instanceof ApiError) {
        const details = error.details ?? {};
        const fieldErrors: Errors = {};
        for (const key of [
          "title", "pay", "category", "place", "area", "city", "peopleNeeded", "date", "start", "end",
          "paymentTerms", "transportConditions", "accessConditions", "description",
        ] as const) {
          if (details[key]) fieldErrors[key] = details[key];
        }
        if (details.workersNeeded) fieldErrors.peopleNeeded = details.workersNeeded;
        setErrors(fieldErrors);
        setFormError(error.message);
      } else {
        setFormError("Не удалось опубликовать. Попробуйте ещё раз.");
      }
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Разместить подработку"
      eyebrow="Новое объявление"
      onClose={onClose}
      footer={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-11 flex-1 rounded-tile border border-line bg-surface text-sm font-medium text-ink-soft transition-colors hover:border-line-strong hover:bg-sunken"
          >
            Отмена
          </button>
          <button
            type="submit"
            form="create-gig-form"
            disabled={busy}
            className="inline-flex h-11 flex-[1.4] items-center justify-center gap-2 rounded-tile bg-accent text-sm font-semibold text-white transition-colors hover:bg-accent-hover active:bg-accent-ink disabled:opacity-60"
          >
            <PlusIcon size={16} />
            {busy ? "Публикуем…" : "Опубликовать"}
          </button>
        </div>
      }
    >
      <form id="create-gig-form" className="space-y-4" onSubmit={handleSubmit} noValidate>
        {formError ? (
          <p role="alert" className="rounded-tile border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
            {formError}
          </p>
        ) : null}
        <div>
          <label htmlFor="create-title" className="mb-1 block text-xs font-medium text-ink-soft">
            Название <span className="text-danger">*</span>
          </label>
          <input
            id="create-title"
            value={form.title}
            data-autofocus="true"
            onChange={(event) => {
              patch({ title: event.target.value });
              clearError("title");
            }}
            placeholder="Курьер на вечер в Хамовниках"
            aria-invalid={errors.title ? "true" : undefined}
            aria-describedby={errors.title ? "create-title-error" : undefined}
            className={fieldClass(Boolean(errors.title))}
          />
          {errors.title ? <ErrorText id="create-title-error">{errors.title}</ErrorText> : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="create-pay" className="mb-1 block text-xs font-medium text-ink-soft">
              Сумма, ₽ <span className="text-danger">*</span>
            </label>
            <input
              id="create-pay"
              value={form.pay}
              inputMode="numeric"
              onChange={(event) => {
                patch({ pay: event.target.value.replace(/\D/g, "").slice(0, 6) });
                clearError("pay");
              }}
              placeholder="2500"
              aria-invalid={errors.pay ? "true" : undefined}
              aria-describedby={errors.pay ? "create-pay-error" : undefined}
              className={`${fieldClass(Boolean(errors.pay))} tnum`}
            />
            {errors.pay ? <ErrorText id="create-pay-error">{errors.pay}</ErrorText> : null}
          </div>

          <div>
            <label htmlFor="create-category" className="mb-1 block text-xs font-medium text-ink-soft">
              Тип работ
            </label>
            <select
              id="create-category"
              value={form.category}
              onChange={(event) => patch({ category: event.target.value as WorkCategory })}
              className={fieldClass(Boolean(errors.category))}
            >
              {CATEGORIES.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            {errors.category ? <ErrorText id="create-category-error">{errors.category}</ErrorText> : null}
          </div>

          <fieldset>
            <legend className="mb-1 text-xs font-medium text-ink-soft">Тип оплаты</legend>
            <div className="grid grid-cols-3 gap-1 rounded-tile bg-sunken p-1">
              {PAY_TYPES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={form.payType === option.value}
                  onClick={() => patch({ payType: option.value })}
                  className={`h-9 rounded-[7px] text-xs font-medium transition-colors ${
                    form.payType === option.value
                      ? "bg-surface text-ink shadow-raise"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset>
            <legend className="mb-1 text-xs font-medium text-ink-soft">Формат</legend>
            <div className="grid grid-cols-2 gap-1 rounded-tile bg-sunken p-1">
              {(
                [
                  { value: "offline", label: "Офлайн" },
                  { value: "remote", label: "Удалённо" },
                ] as { value: WorkFormat; label: string }[]
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={form.format === option.value}
                  onClick={() => patch({ format: option.value })}
                  className={`h-9 rounded-[7px] text-xs font-medium transition-colors ${
                    form.format === option.value
                      ? "bg-surface text-ink shadow-raise"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="relative">
            <label htmlFor="create-place" className="mb-1 block text-xs font-medium text-ink-soft">
              Район / место {form.format === "offline" ? <span className="text-danger">*</span> : null}
            </label>
            <input
              id="create-place"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={suggestionsOpen}
              aria-controls="create-place-suggestions"
              aria-activedescendant={activeSuggestion >= 0 ? `create-place-option-${activeSuggestion}` : undefined}
              value={form.format === "remote" ? "Удалённо" : form.place}
              disabled={form.format === "remote"}
              onChange={(event) => {
                patch({ place: event.target.value });
                clearError("place");
              }}
              onFocus={() => {
                if (suggestions.length > 0) setSuggestionsOpen(true);
              }}
              onKeyDown={(event) => {
                if (!suggestionsOpen || suggestions.length === 0) return;
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setActiveSuggestion((index) => (index + 1) % suggestions.length);
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setActiveSuggestion((index) => (index <= 0 ? suggestions.length - 1 : index - 1));
                } else if (event.key === "Enter" && activeSuggestion >= 0) {
                  event.preventDefault();
                  chooseSuggestion(suggestions[activeSuggestion]);
                } else if (event.key === "Escape") {
                  setSuggestionsOpen(false);
                }
              }}
              placeholder="Центральный район, Светлогорск"
              aria-invalid={errors.place ? "true" : undefined}
              aria-describedby={errors.place ? "create-place-error" : undefined}
              className={`${fieldClass(Boolean(errors.place))} disabled:cursor-not-allowed disabled:bg-sunken disabled:text-muted`}
            />
            {errors.place ? <ErrorText id="create-place-error">{errors.place}</ErrorText> : null}
            {suggestionsLoading ? <p className="mt-1 text-xs text-muted">Ищем адреса…</p> : null}
            {suggestionsError ? <p role="status" className="mt-1 text-xs text-warn">{suggestionsError}</p> : null}
            {suggestionsOpen ? (
              <ul
                id="create-place-suggestions"
                role="listbox"
                aria-label="Подсказки адресов"
                className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-tile border border-line bg-surface p-1 shadow-lift"
              >
                {suggestions.map((suggestion, index) => (
                  <li key={`${suggestion.place}-${suggestion.city}-${index}`}>
                    <button
                      id={`create-place-option-${index}`}
                      type="button"
                      role="option"
                      aria-selected={activeSuggestion === index}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => chooseSuggestion(suggestion)}
                      className={`w-full rounded-[7px] px-3 py-2 text-left text-sm ${
                        activeSuggestion === index ? "bg-accent-soft text-accent-ink" : "text-ink hover:bg-sunken"
                      }`}
                    >
                      <span className="block font-medium">{suggestion.place || suggestion.label}</span>
                      <span className="mt-0.5 block text-xs text-muted">
                        {[suggestion.area, suggestion.city].filter(Boolean).join(", ")}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="create-area" className="mb-1 block text-xs font-medium text-ink-soft">
              Направление / область
            </label>
            <input
              id="create-area"
              value={form.area}
              onChange={(event) => {
                patch({ area: event.target.value });
                clearError("area");
              }}
              placeholder="Калининградская область"
              className={fieldClass(Boolean(errors.area))}
            />
            {errors.area ? <ErrorText id="create-area-error">{errors.area}</ErrorText> : null}
          </div>
          <div>
            <label htmlFor="create-city" className="mb-1 block text-xs font-medium text-ink-soft">
              Город
            </label>
            <input
              id="create-city"
              value={form.city}
              onChange={(event) => {
                patch({ city: event.target.value });
                clearError("city");
              }}
              placeholder="Калининград"
              className={fieldClass(Boolean(errors.city))}
            />
            {errors.city ? <ErrorText id="create-city-error">{errors.city}</ErrorText> : null}
          </div>
          <div>
            <label htmlFor="create-people" className="mb-1 block text-xs font-medium text-ink-soft">
              Сколько человек
            </label>
            <input
              id="create-people"
              type="number"
              min="1"
              max="100"
              value={form.peopleNeeded}
              onChange={(event) => {
                patch({ peopleNeeded: event.target.value });
                clearError("peopleNeeded");
              }}
              aria-invalid={errors.peopleNeeded ? "true" : undefined}
              className={`${fieldClass(Boolean(errors.peopleNeeded))} tnum`}
            />
            {errors.peopleNeeded ? <ErrorText id="create-people-error">{errors.peopleNeeded}</ErrorText> : null}
          </div>
        </div>

        {form.format === "offline" ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="create-payment-terms" className="mb-1 block text-xs font-medium text-ink-soft">
                Условия оплаты
              </label>
              <textarea
                id="create-payment-terms"
                rows={2}
                maxLength={300}
                value={form.paymentTerms}
                onChange={(event) => patch({ paymentTerms: event.target.value })}
                placeholder="Наличные после смены"
                className="w-full rounded-tile border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/80 focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="create-transport" className="mb-1 block text-xs font-medium text-ink-soft">
                Транспорт
              </label>
              <textarea
                id="create-transport"
                rows={2}
                maxLength={300}
                value={form.transportConditions}
                onChange={(event) => patch({ transportConditions: event.target.value })}
                placeholder="Доставка от вокзала"
                className="w-full rounded-tile border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/80 focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="create-access" className="mb-1 block text-xs font-medium text-ink-soft">
                Доступ / пропуск
              </label>
              <textarea
                id="create-access"
                rows={2}
                maxLength={300}
                value={form.accessConditions}
                onChange={(event) => patch({ accessConditions: event.target.value })}
                placeholder="Документ для КПП, пропуск оформим"
                className="w-full rounded-tile border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/80 focus:border-accent focus:outline-none"
              />
            </div>
          </div>
        ) : null}

        <div>
          <label htmlFor="create-date" className="mb-1 block text-xs font-medium text-ink-soft">
            Дата смены <span className="text-danger">*</span>
          </label>
          <input
            id="create-date"
            type="date"
            min={dateInputValue(new Date())}
            max={dateOffsetValue(MAX_SCHEDULE_DAYS)}
            value={form.date}
            onChange={(event) => {
              patch({ date: event.target.value });
              clearError("date");
            }}
            aria-invalid={errors.date ? "true" : undefined}
            aria-describedby={errors.date ? "create-date-error" : undefined}
            className={fieldClass(Boolean(errors.date))}
          />
          {errors.date ? <ErrorText id="create-date-error">{errors.date}</ErrorText> : null}
          <div className="mt-2 flex gap-2">
            {[
              { label: "Сегодня", value: dateOffsetValue(0) },
              { label: "Завтра", value: dateOffsetValue(1) },
            ].map((option) => (
              <button
                key={option.label}
                type="button"
                aria-pressed={form.date === option.value}
                onClick={() => {
                  patch({ date: option.value });
                  clearError("date");
                }}
                className={`h-8 rounded-pill border px-3 text-xs font-medium ${
                  form.date === option.value
                    ? "border-accent bg-accent-soft text-accent-ink"
                    : "border-line bg-surface text-ink-soft hover:border-line-strong"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="create-start" className="mb-1 block text-xs font-medium text-ink-soft">
              Начало смены <span className="text-danger">*</span>
            </label>
            <input
              id="create-start"
              type="time"
              value={form.start}
              onChange={(event) => {
                patch({ start: event.target.value });
                clearError("start");
              }}
              aria-invalid={errors.start ? "true" : undefined}
              aria-describedby={errors.start ? "create-start-error" : undefined}
              className={`${fieldClass(Boolean(errors.start))} tnum`}
            />
            {errors.start ? <ErrorText id="create-start-error">{errors.start}</ErrorText> : null}
          </div>

          <div>
            <label htmlFor="create-end" className="mb-1 block text-xs font-medium text-ink-soft">
              Окончание смены <span className="text-danger">*</span>
            </label>
            <input
              id="create-end"
              type="time"
              value={form.end}
              onChange={(event) => {
                patch({ end: event.target.value });
                clearError("end");
              }}
              aria-invalid={errors.end ? "true" : undefined}
              aria-describedby={errors.end ? "create-end-error" : undefined}
              className={`${fieldClass(Boolean(errors.end))} tnum`}
            />
            {errors.end ? <ErrorText id="create-end-error">{errors.end}</ErrorText> : null}
          </div>
        </div>

        <div>
          <label htmlFor="create-description" className="mb-1 block text-xs font-medium text-ink-soft">
            Описание <span className="text-danger">*</span>
          </label>
          <textarea
            id="create-description"
            rows={5}
            value={form.description}
            onChange={(event) => {
              patch({ description: event.target.value });
              clearError("description");
            }}
            placeholder="Что нужно сделать, где встретиться, что взять с собой. Чем конкретнее, тем больше откликов."
            aria-invalid={errors.description ? "true" : undefined}
            aria-describedby={errors.description ? "create-description-error" : "create-description-hint"}
            className={`w-full rounded-tile border bg-surface px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-muted/80 focus:outline-none ${
              errors.description ? "border-danger focus:border-danger" : "border-line hover:border-line-strong focus:border-accent"
            }`}
          />
          {errors.description ? (
            <ErrorText id="create-description-error">{errors.description}</ErrorText>
          ) : (
            <p id="create-description-hint" className="mt-1 text-xs text-muted">
              Минимум 40 символов. {form.description.trim().length}/40
            </p>
          )}
        </div>

        <div>
          <label htmlFor="create-contact" className="mb-1 block text-xs font-medium text-ink-soft">
            Контакт для связи <span className="text-muted">(необязательно)</span>
          </label>
          <input
            id="create-contact"
            value={form.contact}
            onChange={(event) => patch({ contact: event.target.value })}
            placeholder="+7 900 000-00-00 или @nickname"
            className={fieldClass(false)}
          />
        </div>

        <fieldset className="rounded-tile border border-line bg-canvas/60 p-3">
          <legend className="px-1 text-xs font-semibold uppercase tracking-[0.1em] text-muted">Отметки</legend>
          <div className="space-y-1">
            <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm text-ink-soft">
              <input
                type="checkbox"
                checked={form.urgent}
                onChange={(event) => patch({ urgent: event.target.checked })}
                className="h-[18px] w-[18px] accent-[var(--color-accent)]"
              />
              Срочно — нужен человек сегодня
            </label>
            <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm text-ink-soft">
              <input
                type="checkbox"
                checked={form.noExperience}
                onChange={(event) => patch({ noExperience: event.target.checked })}
                className="h-[18px] w-[18px] accent-[var(--color-accent)]"
              />
              Без опыта
            </label>
            <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm text-ink-soft">
              <input
                type="checkbox"
                checked={form.sameDayPay}
                onChange={(event) => patch({ sameDayPay: event.target.checked })}
                className="h-[18px] w-[18px] accent-[var(--color-accent)]"
              />
              Оплата в день смены
            </label>
            <label className="flex min-h-9 cursor-pointer items-start gap-2.5 pt-1 text-sm text-ink-soft">
              <input
                type="checkbox"
                checked={form.autoCloseOnReply}
                onChange={(event) => patch({ autoCloseOnReply: event.target.checked })}
                className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[var(--color-accent)]"
              />
              <span>
                Закрывать набор автоматически после первого отклика
                <span className="mt-0.5 block text-2xs leading-snug text-muted">
                  Для лёгких разовых задач: выгулять собаку, разово доставить заказ, набрать текст.
                </span>
              </span>
            </label>
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
