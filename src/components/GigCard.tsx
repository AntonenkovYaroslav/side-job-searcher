import { WORK_CATEGORY_LABEL, type Gig } from "../types";
import {
  dateLabel,
  formatPay,
  hoursWord,
  payUnit,
  payoutsWord,
  plural,
  timeAgo,
  timeRange,
} from "../lib/format";
import { ArrowRightIcon, BoltIcon, CheckIcon, ClockIcon, LockIcon, PinIcon } from "./icons";

type GigCardProps = {
  gig: Gig;
  onOpen: () => void;
  onQuickRespond: () => void;
};

export function GigCard({ gig, onOpen, onQuickRespond }: GigCardProps) {
  const extraTags = gig.tags.length - 3;

  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`Открыть подработку: ${gig.title}`}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
      className="group flex h-full cursor-pointer flex-col rounded-tile border border-line bg-surface p-4 shadow-raise transition-[border-color,box-shadow] duration-200 hover:border-line-strong hover:shadow-lift focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-2xs font-semibold uppercase tracking-[0.1em] text-muted">
            {gig.employer.name}
          </p>
          <h3 className="mt-1 [overflow-wrap:anywhere]">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onOpen();
              }}
              className="card__titlelink text-left text-lg font-semibold leading-snug tracking-[-0.01em] text-ink underline-offset-4 hover:text-accent hover:underline focus-visible:underline"
            >
              {gig.title}
            </button>
          </h3>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {gig.urgent ? (
            <span className="inline-flex items-center gap-1 rounded-pill bg-warn-soft px-2 py-0.5 text-2xs font-semibold text-warn">
              <BoltIcon size={11} />
              Срочно
            </span>
          ) : null}
          {gig.isOwner ? (
            <span className="rounded-pill border border-line px-2 py-0.5 text-2xs font-medium text-muted">
              Ваше объявление
            </span>
          ) : null}
        </div>
      </div>

      <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-2xs text-muted">
        {gig.employer.verified ? (
          <span className="inline-flex items-center gap-1 font-medium text-ok">
            <CheckIcon size={11} />
            Проверен
          </span>
        ) : null}
        {gig.employer.isNewAccount ? (
          <span className="inline-flex items-center gap-1 rounded-pill bg-warn-soft px-1.5 py-0.5 font-medium text-warn">
            Новый аккаунт
          </span>
        ) : null}
        <span className="rounded-pill border border-line bg-surface px-1.5 py-0.5 font-medium text-ink-soft">
          {WORK_CATEGORY_LABEL[gig.category]}
        </span>
        <span>
          {gig.employer.confirmedPayouts > 0
            ? `${gig.employer.confirmedPayouts} ${payoutsWord(gig.employer.confirmedPayouts)}`
            : "выплат пока нет"}
        </span>
        {gig.employer.closedGigs > 0 ? (
          <span>
            · {gig.employer.closedGigs}{" "}
            {plural(gig.employer.closedGigs, "задача закрыта", "задачи закрыто", "задач закрыто")}
          </span>
        ) : null}
        {gig.employer.reputationWarning ? (
          <span className="font-medium text-warn">
            · {gig.employer.uniqueWorkersCount ?? 0} уник. исполнителей
          </span>
        ) : null}
        <span>· {timeAgo(gig.publishedAt)}</span>
      </p>

      <div className="mt-2 flex items-center gap-1.5 text-xs text-muted">
        <span className="shrink-0">
          <PinIcon size={14} />
        </span>
        <span className="truncate">
          {gig.format === "remote"
            ? "Удалённо"
            : `${gig.area ? `${gig.area}, ` : ""}${gig.place}, ${gig.city}`}
        </span>
        <span className="text-line-strong" aria-hidden="true">
          ·
        </span>
        <span className="shrink-0">{gig.format === "remote" ? "удалённый формат" : "офлайн"}</span>
      </div>
      {gig.workersNeeded > 1 ? (
        <p className="mt-2 text-xs font-medium text-ink-soft">Нужно людей: {gig.workersNeeded}</p>
      ) : null}

      <div className="mt-3 flex items-stretch rounded-tile border border-line/70 bg-sunken/70">
        <div className="flex min-w-0 flex-1 flex-col justify-center px-3 py-2">
          <p className="text-lg font-semibold leading-tight text-ink">
            <span className="tnum">{formatPay(gig)}</span>{" "}
            <span className="text-xs font-normal text-muted">{payUnit(gig)}</span>
          </p>
          {gig.sameDayPay ? (
            <p className="mt-0.5 inline-flex items-center gap-1 text-2xs font-medium text-ok">
              <CheckIcon size={11} />
              оплата в день смены
            </p>
          ) : (
            <p className="mt-0.5 text-2xs text-muted">
              {gig.hours} {hoursWord(gig.hours)} · оплата по договору
            </p>
          )}
        </div>
        <div className="flex min-w-[136px] flex-col justify-center border-l border-line/70 px-3 py-2">
          <p className="text-xs font-semibold leading-tight text-ink">{dateLabel(gig.dayOffset)}</p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-2xs text-muted">
            <ClockIcon size={12} />
            {timeRange(gig)}
          </p>
        </div>
      </div>

      <p className="mt-3 line-clamp-2 overflow-hidden text-sm leading-relaxed text-ink-soft [overflow-wrap:anywhere]">{gig.summary}</p>

      {gig.autoCloseOnReply ? (
        <p className="mt-3 text-2xs font-medium leading-snug">
          <span
            className="inline-flex items-center gap-1 rounded-pill bg-accent-soft px-2 py-0.5 text-accent-ink"
            title="Набор закроется после первого отклика"
          >
            <BoltIcon size={10} />
            Быстрый старт · 1 отклик
          </span>
        </p>
      ) : null}

      {gig.closed ? (
        <p className="mt-2.5 flex items-center gap-1.5 rounded-tile border border-line bg-sunken px-2.5 py-2 text-xs font-medium text-ink">
          <LockIcon size={13} />
          Набор закрыт · исполнитель найден
        </p>
      ) : null}

      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Теги">
        {gig.tags.slice(0, 3).map((tag) => (
          <li key={tag}>
            <span className="inline-flex items-center rounded-pill border border-line bg-surface px-2 py-0.5 text-2xs font-medium text-ink-soft">
              {tag}
            </span>
          </li>
        ))}
        {extraTags > 0 ? (
          <li>
            <span className="inline-flex items-center rounded-pill border border-line bg-sunken px-2 py-0.5 text-2xs font-medium text-muted">
              +{extraTags}
            </span>
          </li>
        ) : null}
      </ul>

      <div className="mt-auto flex items-center gap-2 pt-4">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onOpen();
          }}
          className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-tile border border-line bg-surface px-3 text-sm font-medium text-ink-soft transition-colors hover:border-line-strong hover:bg-sunken hover:text-ink active:bg-line/60"
        >
          Подробнее
          <ArrowRightIcon size={14} />
        </button>
        {gig.responded ? (
          <span
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-tile bg-ok-soft px-3 text-sm font-semibold text-ok"
            title="Отклик сохранён — откройте подработку, чтобы отменить"
          >
            <CheckIcon size={14} />
            Вы откликнулись
          </span>
        ) : closed ? (
          <button
            type="button"
            disabled
            className="inline-flex h-10 flex-1 cursor-not-allowed items-center justify-center gap-1.5 rounded-tile border border-line bg-sunken px-3 text-sm font-semibold text-muted"
          >
            <LockIcon size={14} />
            Набор закрыт
          </button>
        ) : (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onQuickRespond();
            }}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-tile bg-accent px-3 text-sm font-semibold text-white transition-colors hover:bg-accent-hover active:bg-accent-ink"
          >
            Откликнуться
          </button>
        )}
      </div>
    </article>
  );
}
