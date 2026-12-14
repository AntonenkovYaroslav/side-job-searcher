import { useState, type FormEvent } from "react";
import { WORK_CATEGORY_LABEL, type Gig, type User } from "../types";
import {
  dateLabel,
  formatPay,
  hoursWord,
  isPhoneLike,
  longDateLabel,
  payUnit,
  payoutsWord,
  plural,
  timeAgo,
  timeRange,
} from "../lib/format";
import { Modal } from "./Modal";
import { BoltIcon, CheckIcon, ClockIcon, LockIcon, PinIcon, SendIcon } from "./icons";

type GigModalProps = {
  gig: Gig;
  user: User | null;
  autoFocusForm?: boolean;
  onClose: () => void;
  onRespond: (gigId: string, message: string) => void;
  onWithdraw: (gigId: string) => void;
  onRequireAuth: () => void;
};

function formatResponseDate(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("ru-RU", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function monthYear(value: string): string {
  return new Date(value).toLocaleDateString("ru-RU", { month: "long", year: "numeric" });
}

export function GigModal({
  gig,
  user,
  autoFocusForm,
  onClose,
  onRespond,
  onWithdraw,
  onRequireAuth,
}: GigModalProps) {
  const [message, setMessage] = useState("");
  const { employer } = gig;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onRespond(gig.id, message.trim());
  }

  return (
    <Modal title={gig.title} eyebrow={employer.name} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-pill border border-line bg-surface px-2 py-0.5 text-2xs font-medium text-ink-soft">
          {gig.format === "offline" ? <PinIcon size={12} /> : null}
          {gig.format === "remote" ? "Удалённо" : "Офлайн"}
        </span>
        <span className="rounded-pill bg-accent-soft px-2 py-0.5 text-2xs font-semibold text-accent-ink">
          {WORK_CATEGORY_LABEL[gig.category]}
        </span>
        {gig.format === "offline" ? (
          <span className="inline-flex items-center gap-1 rounded-pill bg-sunken px-2 py-0.5 text-2xs font-medium text-ink-soft">
            {gig.area ? `${gig.area}, ` : ""}{gig.place}, {gig.city}
          </span>
        ) : null}
        {gig.workersNeeded > 1 ? (
          <span className="rounded-pill bg-sunken px-2 py-0.5 text-2xs font-medium text-ink-soft">
            Нужно людей: {gig.workersNeeded}
          </span>
        ) : null}
        {gig.urgent ? (
          <span className="inline-flex items-center gap-1 rounded-pill bg-warn-soft px-2 py-0.5 text-2xs font-semibold text-warn">
            <BoltIcon size={11} />
            Срочно
          </span>
        ) : null}
        {gig.noExperience ? (
          <span className="rounded-pill bg-ok-soft px-2 py-0.5 text-2xs font-semibold text-ok">Без опыта</span>
        ) : (
          <span className="rounded-pill border border-line px-2 py-0.5 text-2xs font-medium text-muted">
            Нужен опыт
          </span>
        )}
        {gig.sameDayPay ? (
          <span className="rounded-pill border border-line px-2 py-0.5 text-2xs font-medium text-ink-soft">
            Оплата в тот же день
          </span>
        ) : null}
        {gig.autoCloseOnReply ? (
          <span className="inline-flex items-center gap-1 rounded-pill bg-accent-soft px-2 py-0.5 text-2xs font-semibold text-accent-ink">
            <BoltIcon size={11} />
            Быстрый старт · закрывается после 1-го отклика
          </span>
        ) : null}
        {gig.closed ? (
          <span className="inline-flex items-center gap-1 rounded-pill bg-sunken px-2 py-0.5 text-2xs font-semibold text-ink">
            <LockIcon size={11} />
            Набор закрыт
          </span>
        ) : null}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-tile border border-line/70 bg-sunken/70 px-3 py-2.5">
          <p className="text-2xs uppercase tracking-[0.1em] text-muted">Оплата</p>
          <p className="mt-0.5 text-xl font-semibold text-ink">
            <span className="tnum">{formatPay(gig)}</span>{" "}
            <span className="text-xs font-normal text-muted">{payUnit(gig)}</span>
          </p>
          <p className="mt-0.5 text-2xs text-muted">
            {gig.hours} {hoursWord(gig.hours)} работы
          </p>
        </div>
        <div className="rounded-tile border border-line/70 bg-sunken/70 px-3 py-2.5">
          <p className="text-2xs uppercase tracking-[0.1em] text-muted">Когда</p>
          <p className="mt-0.5 text-sm font-semibold text-ink">{dateLabel(gig.dayOffset)}</p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted">
            <ClockIcon size={12} />
            {timeRange(gig)}
          </p>
        </div>
      </div>

      {gig.format === "offline" &&
      (gig.paymentTerms || gig.transportConditions || gig.accessConditions) ? (
        <section className="mt-4 rounded-tile border border-line bg-canvas/60 p-3">
          <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">Условия смены</h3>
          <dl className="mt-2 space-y-1.5 text-sm">
            {gig.paymentTerms ? (
              <div><dt className="inline font-medium text-ink">Оплата: </dt><dd className="inline text-ink-soft">{gig.paymentTerms}</dd></div>
            ) : null}
            {gig.transportConditions ? (
              <div><dt className="inline font-medium text-ink">Транспорт: </dt><dd className="inline text-ink-soft">{gig.transportConditions}</dd></div>
            ) : null}
            {gig.accessConditions ? (
              <div><dt className="inline font-medium text-ink">Доступ: </dt><dd className="inline text-ink-soft">{gig.accessConditions}</dd></div>
            ) : null}
          </dl>
        </section>
      ) : null}

      <section className="mt-4 rounded-tile border border-line bg-canvas/60 p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-2xs font-semibold uppercase tracking-[0.1em] text-muted">Работодатель</p>
            <p className="mt-0.5 truncate text-sm font-semibold text-ink">{employer.name}</p>
            <p className="mt-0.5 text-2xs text-muted">
              {employer.city} · на сервисе с {monthYear(employer.createdAt)}
            </p>
          </div>
          {employer.verified ? (
            <span className="inline-flex items-center gap-1 rounded-pill bg-ok-soft px-2 py-0.5 text-2xs font-semibold text-ok">
              <CheckIcon size={12} />
              Проверен
            </span>
          ) : null}
        </div>
        {employer.isNewAccount || employer.reputationWarning ? (
          <p className="mt-2 rounded-tile border border-warn/30 bg-warn-soft px-2.5 py-2 text-xs leading-relaxed text-warn">
            {employer.isNewAccount ? "Новый аккаунт. " : ""}
            Мало подтверждённой истории: {employer.uniqueWorkersCount ?? employer.confirmedPayouts} уникальных исполнителей.
            {(employer.repeatedPayouts ?? 0) > 0 || (employer.quickPayouts ?? 0) > 0 || (employer.selfPayouts ?? 0) > 0
              ? ` Есть подозрительные отметки: повторные выплаты — ${employer.repeatedPayouts ?? 0}, слишком ранние — ${employer.quickPayouts ?? 0}, самовыплаты — ${employer.selfPayouts ?? 0}.`
              : ""}
          </p>
        ) : null}
        <dl className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-tile bg-surface px-2.5 py-2">
            <dt className="text-2xs text-muted">Уникальных исполнителей с выплатой</dt>
            <dd className="tnum mt-0.5 text-sm font-semibold text-ink">
              {employer.uniqueWorkersCount ?? employer.confirmedPayouts}{" "}
              <span className="text-xs font-normal text-muted">
                {payoutsWord(employer.uniqueWorkersCount ?? employer.confirmedPayouts)} ·{" "}
                {plural(employer.uniqueWorkersCount ?? employer.confirmedPayouts, "исполнитель", "исполнителя", "исполнителей")}
              </span>
            </dd>
          </div>
          <div className="rounded-tile bg-surface px-2.5 py-2">
            <dt className="text-2xs text-muted">Закрытых задач</dt>
            <dd className="tnum mt-0.5 text-sm font-semibold text-ink">
              {employer.closedGigs}
              {employer.confirmedPayouts === 0 ? (
                <span className="ml-1 text-xs font-normal text-muted">· пока без истории выплат</span>
              ) : null}
            </dd>
          </div>
        </dl>
      </section>

      <section className="mt-5">
        <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">Описание</h3>
        <p className="mt-2 text-base leading-relaxed text-ink-soft">{gig.description}</p>
      </section>

      {gig.requirements.length > 0 ? (
        <section className="mt-5">
          <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">Требования</h3>
          <ul className="mt-2 space-y-1.5">
            {gig.requirements.map((item) => (
              <li key={item} className="flex gap-2 text-sm text-ink-soft">
                <span className="mt-0.5 shrink-0 text-ok">
                  <CheckIcon size={14} />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-5 rounded-tile border border-line bg-canvas/60 p-3">
        <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">График</h3>
        <p className="mt-1.5 text-sm text-ink-soft">{gig.schedule}</p>
        <p className="mt-1 text-2xs text-muted">
          {longDateLabel(gig.dayOffset)} · опубликовано {timeAgo(gig.publishedAt)}
        </p>
      </section>

      <section className="mt-5">
        <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">Контакт</h3>
        <div className="mt-2 flex flex-col gap-1 text-sm">
          <p className="font-medium text-ink">{gig.contact.name}</p>
          {isPhoneLike(gig.contact.phone) ? (
            <a
              href={`tel:${gig.contact.phone.replace(/[^\d+]/g, "")}`}
              className="w-fit font-medium text-accent underline-offset-2 hover:underline"
            >
              {gig.contact.phone}
            </a>
          ) : (
            <p className="text-ink-soft">{gig.contact.phone}</p>
          )}
          <p className="text-xs text-muted">{gig.contact.note}</p>
        </div>
      </section>

      <section className="mt-6 border-t border-line pt-5">
        {gig.isOwner ? (
          <div className="rounded-tile bg-sunken px-3 py-2.5 text-sm text-ink-soft">
            <p className="font-medium text-ink">Это ваше объявление.</p>
            <p className="mt-1">
              Откликов: {gig.applicationsCount}. Все отклики и выплаты — в разделе «Мои подработки».
            </p>
          </div>
        ) : gig.responded && gig.myApplication ? (
          <div className="rounded-tile border border-ok/25 bg-ok-soft/70 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-ok">
              <CheckIcon size={16} />
              Вы откликнулись
            </p>
            <p className="mt-1 text-sm text-ink-soft">
              {formatResponseDate(gig.myApplication.createdAt)} · {user?.name}
            </p>
            {gig.myApplication.message ? (
              <p className="mt-2 rounded-tile bg-surface/70 px-2.5 py-2 text-sm leading-relaxed text-ink-soft">
                {gig.myApplication.message}
              </p>
            ) : null}
            <p className="mt-1 text-xs text-muted">Отклик сохранён в аккаунте и виден работодателю.</p>
            {gig.closed ? (
              <p className="mt-3 flex items-center gap-1.5 rounded-tile border border-line bg-surface px-2.5 py-2 text-xs font-medium text-ink">
                <LockIcon size={13} />
                Набор закрыт · исполнитель найден
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => onWithdraw(gig.id)}
              className="mt-3 inline-flex h-10 items-center rounded-tile border border-line bg-surface px-3 text-sm font-medium text-ink-soft transition-colors hover:border-danger/40 hover:text-danger"
            >
              Отменить отклик
            </button>
            {gig.closed && gig.autoCloseOnReply ? (
              <p className="mt-2 text-xs text-muted">После отмены набор снова откроется для откликов.</p>
            ) : null}
          </div>
        ) : gig.closed ? (
          <div className="rounded-tile border border-line bg-sunken p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
              <LockIcon size={15} />
              Набор закрыт · исполнитель найден
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
              {gig.autoCloseOnReply
                ? "Лёгкая задача закрылась после первого отклика. Посмотрите другие смены рядом — новые появляются каждый день."
                : "Отклики на эту подработку больше не принимаются. Посмотрите другие смены рядом — новые появляются каждый день."}
            </p>
            <button
              type="button"
              disabled
              className="mt-3 inline-flex h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-tile border border-line bg-surface text-sm font-semibold text-muted"
            >
              <LockIcon size={15} />
              Отклики закрыты
            </button>
          </div>
        ) : !user ? (
          <div className="rounded-tile border border-line bg-canvas/60 p-4">
            <h3 className="text-base font-semibold text-ink">Войдите, чтобы откликнуться</h3>
            <p className="mt-1 text-sm text-muted">
              Отклик привязывается к аккаунту: работодатель увидит ваше имя и логин, а вы — историю и выплаты.
            </p>
            <button
              type="button"
              onClick={onRequireAuth}
              className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-tile bg-accent text-sm font-semibold text-white transition-colors hover:bg-accent-hover active:bg-accent-ink"
            >
              <SendIcon size={16} />
              Войти или зарегистрироваться
            </button>
          </div>
        ) : user.role === "employer" ? (
          <p className="rounded-tile bg-sunken px-3 py-2.5 text-sm text-ink-soft">
            Вы вошли как работодатель. Откликаться на подработки могут соискатели — выберите роль при регистрации
            или войдите другим аккаунтом.
          </p>
        ) : (
          <div id="respond-form">
            <h3 className="text-base font-semibold text-ink">Откликнуться на подработку</h3>
            <p className="mt-1 text-sm text-muted">
              Отклик от имени {user.name}. Сообщение увидит только работодатель.
            </p>
            {gig.autoCloseOnReply ? (
              <p className="mt-2 flex items-start gap-1.5 rounded-tile bg-accent-soft px-2.5 py-2 text-xs leading-relaxed text-accent-ink">
                <BoltIcon size={12} />
                <span>Лёгкая разовая задача: набор закроется после вашего отклика.</span>
              </p>
            ) : null}
            <form className="mt-3 space-y-3" onSubmit={handleSubmit} noValidate>
              <div>
                <label htmlFor="respond-message" className="mb-1 block text-xs font-medium text-ink-soft">
                  Сообщение работодателю (необязательно)
                </label>
                <textarea
                  id="respond-message"
                  name="message"
                  rows={3}
                  value={message}
                  data-autofocus={autoFocusForm ? "true" : undefined}
                  onChange={(event) => setMessage(event.target.value)}
                  maxLength={500}
                  placeholder="Свободен завтра, работал на похожей задаче."
                  className="w-full rounded-tile border border-line bg-surface px-3 py-2 text-sm leading-relaxed text-ink placeholder:text-muted/80 hover:border-line-strong focus:border-accent focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-tile bg-accent text-sm font-semibold text-white transition-colors hover:bg-accent-hover active:bg-accent-ink"
              >
                <SendIcon size={16} />
                Отправить отклик
              </button>
            </form>
          </div>
        )}
      </section>
    </Modal>
  );
}
