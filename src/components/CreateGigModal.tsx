import { useState, type FormEvent } from "react";
import type { PayType, WorkFormat } from "../types";
import { ApiError, type CreateGigInput } from "../lib/api";
import { dateLabel, minutesOf } from "../lib/format";
import { Modal } from "./Modal";
import { ChevronDownIcon, PlusIcon } from "./icons";

type CreateGigModalProps = {
  onClose: () => void;
  onCreate: (input: CreateGigInput) => Promise<void>;
};

interface FormState {
  title: string;
  pay: string;
  payType: PayType;
  format: WorkFormat;
  place: string;
  area: string;
  city: string;
  peopleNeeded: string;
  paymentTerms: string;
  transportConditions: string;
  accessConditions: string;
  dayOffset: number;
  time: string;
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
  format: "offline",
  place: "",
  area: "",
  city: "Калининград",
  peopleNeeded: "1",
  paymentTerms: "",
  transportConditions: "",
  accessConditions: "",
  dayOffset: 0,
  time: "",
  description: "",
  contact: "",
  urgent: false,
  noExperience: true,
  sameDayPay: true,
  autoCloseOnReply: false,
};

type Errors = Partial<Record<
  "title" | "pay" | "place" | "area" | "city" | "peopleNeeded" | "paymentTerms" |
  "transportConditions" | "accessConditions" | "time" | "description",
  string
>>;

const TIME_PATTERN = /^([01]?\d|2[0-3]):[0-5]\d\s*[–-]\s*([01]?\d|2[0-3]):[0-5]\d$/;

const PAY_TYPES: { value: PayType; label: string }[] = [
  { value: "shift", label: "За смену" },
  { value: "hour", label: "За час" },
  { value: "task", label: "За задачу" },
];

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

  function patch(next: Partial<FormState>) {
    setForm((prev) => ({ ...prev, ...next }));
  }

  function clearError(key: keyof Errors) {
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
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
    const time = form.time.trim();

    if (title.length < 5) next.title = "Название от 5 символов: что именно нужно сделать.";
    if (!Number.isFinite(pay) || pay < 100) next.pay = "Укажите сумму от 100 ₽.";
    if (form.format === "offline" && place.length < 2) next.place = "Укажите район и город.";
    if (!Number.isInteger(peopleNeeded) || peopleNeeded < 1 || peopleNeeded > 100) {
      next.peopleNeeded = "Количество людей от 1 до 100.";
    }
    if (!TIME_PATTERN.test(time)) next.time = "Формат времени: 18:00–23:00.";
    if (description.length < 40) next.description = "Опишите задачу подробнее — минимум 40 символов.";

    setErrors(next);
    if (Object.keys(next).length > 0) {
      const firstKey = Object.keys(next)[0];
      const field = document.getElementById(`create-${firstKey}`);
      field?.scrollIntoView({ block: "center", behavior: "smooth" });
      field?.focus({ preventScroll: true });
      return;
    }

    const [startRaw, endRaw] = time.split(/[–-]/).map((part) => part.trim());
    const start = startRaw.padStart(5, "0");
    const end = endRaw.padStart(5, "0");
    const durationMinutes = (minutesOf(end) - minutesOf(start) + 24 * 60) % (24 * 60);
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
        format: form.format,
        place: form.format === "remote" ? "Удалённо" : place,
        area,
        city: form.city.trim() || "Калининград",
        peopleNeeded,
        paymentTerms: form.paymentTerms.trim(),
        transportConditions: form.transportConditions.trim(),
        accessConditions: form.accessConditions.trim(),
        dayOffset: form.dayOffset,
        start,
        end,
        schedule: `${dateLabel(form.dayOffset)}, ${start}–${end}. Подробности уточняйте в переписке.`,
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
          "title", "pay", "place", "area", "city", "peopleNeeded", "paymentTerms",
          "transportConditions", "accessConditions", "description",
        ] as const) {
          if (details[key]) fieldErrors[key] = details[key];
        }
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

          <div>
            <label htmlFor="create-place" className="mb-1 block text-xs font-medium text-ink-soft">
              Район / место {form.format === "offline" ? <span className="text-danger">*</span> : null}
            </label>
            <input
              id="create-place"
              value={form.format === "remote" ? "Удалённо" : form.place}
              disabled={form.format === "remote"}
              onChange={(event) => {
                patch({ place: event.target.value });
                clearError("place");
              }}
              placeholder="Центральный район, Светлогорск"
              aria-invalid={errors.place ? "true" : undefined}
              aria-describedby={errors.place ? "create-place-error" : undefined}
              className={`${fieldClass(Boolean(errors.place))} disabled:cursor-not-allowed disabled:bg-sunken disabled:text-muted`}
            />
            {errors.place ? <ErrorText id="create-place-error">{errors.place}</ErrorText> : null}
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

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="create-day" className="mb-1 block text-xs font-medium text-ink-soft">
              Дата
            </label>
            <div className="relative">
              <select
                id="create-day"
                value={form.dayOffset}
                onChange={(event) => patch({ dayOffset: Number(event.target.value) })}
                className={`${fieldClass(false)} appearance-none pr-9`}
              >
                {Array.from({ length: 7 }, (_, index) => (
                  <option key={index} value={index}>
                    {dateLabel(index)}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted">
                <ChevronDownIcon size={16} />
              </span>
            </div>
          </div>

          <div>
            <label htmlFor="create-time" className="mb-1 block text-xs font-medium text-ink-soft">
              Время <span className="text-danger">*</span>
            </label>
            <input
              id="create-time"
              value={form.time}
              onChange={(event) => {
                patch({ time: event.target.value });
                clearError("time");
              }}
              placeholder="18:00–23:00"
              aria-invalid={errors.time ? "true" : undefined}
              aria-describedby={errors.time ? "create-time-error" : undefined}
              className={`${fieldClass(Boolean(errors.time))} tnum`}
            />
            {errors.time ? <ErrorText id="create-time-error">{errors.time}</ErrorText> : null}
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
