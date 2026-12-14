import { formatMoney, dateLabel, payTypeLabel, timeRange, payoutsWord, plural } from "../lib/format";
import type { Profile, User } from "../types";
import type { TelegramStatus } from "../lib/api";
import { ArrowRightIcon, BriefcaseIcon, CheckIcon, ClockIcon, InboxIcon, PinIcon, SendIcon, TrashIcon } from "./icons";

type ProfileViewProps = {
  user: User;
  profile: Profile | null;
  loading: boolean;
  error: string | null;
  onOpenGig: (id: string) => void;
  onWithdraw: (id: string) => void;
  onClaimPayout: (gigId: string, workerId: number) => void;
  onConfirmPayout: (gigId: string) => void;
  onDeleteGig: (id: string) => void;
  onCreate: () => void;
  onRetry: () => void;
  onLogout: () => void;
  onSwitchRole: (role: User["role"]) => void;
  telegramStatus: TelegramStatus | null;
  telegramLink: { url: string; expiresAt: string } | null;
  telegramError: string | null;
  telegramBusy: boolean;
  onCreateTelegramLink: () => void;
  onRefreshTelegram: () => void;
};

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-tile border border-line bg-surface px-3 py-2.5">
      <p className="text-2xs uppercase tracking-[0.1em] text-muted">{label}</p>
      <p className="tnum mt-0.5 text-lg font-semibold text-ink">{value}</p>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  if (status === "hired") {
    return (
      <span className="inline-flex items-center gap-1 rounded-pill bg-ok-soft px-2 py-0.5 text-2xs font-semibold text-ok">
        <CheckIcon size={12} /> Вас выбрали
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-pill bg-sunken px-2 py-0.5 text-2xs font-semibold text-ink-soft">
      <ClockIcon size={12} /> Отклик отправлен
    </span>
  );
}

function formatWhen(createdAt: string): string {
  return new Date(createdAt).toLocaleString("ru-RU", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ProfileView({
  user,
  profile,
  loading,
  error,
  onOpenGig,
  onWithdraw,
  onClaimPayout,
  onConfirmPayout,
  onDeleteGig,
  onCreate,
  onRetry,
  onLogout,
  onSwitchRole,
  telegramStatus,
  telegramLink,
  telegramError,
  telegramBusy,
  onCreateTelegramLink,
  onRefreshTelegram,
}: ProfileViewProps) {
  if (loading && !profile) {
    return (
      <div className="rounded-tile border border-line bg-surface p-6 text-sm text-muted">Загружаем профиль…</div>
    );
  }

  if (error) {
    return (
      <div className="space-y-3">
        <section className="rounded-tile border border-line bg-surface p-4 shadow-raise">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-2xs font-semibold uppercase tracking-[0.1em] text-muted">
                {user.role === "employer" ? "Работодатель" : "Соискатель"}
              </p>
              <h2 className="mt-1 text-xl font-semibold tracking-[-0.01em] text-ink">{user.name}</h2>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex h-10 items-center rounded-tile border border-line bg-surface px-3 text-sm font-medium text-ink-soft transition-colors hover:border-line-strong hover:bg-sunken"
            >
              Выйти
            </button>
          </div>
        </section>
        <div className="rounded-tile border border-danger/40 bg-danger-soft p-4 text-sm text-danger">
          <p>{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 rounded-tile border border-danger/40 bg-surface px-3 py-1.5 text-xs font-medium text-danger"
          >
            Повторить
          </button>
        </div>
      </div>
    );
  }

  if (!profile) return null;

  const isEmployer = user.role === "employer";
  const employerGigs = profile.gigs ?? [];
  const seekerApplications = profile.applications ?? [];

  return (
    <div className="space-y-4">
      <section className="rounded-tile border border-line bg-surface p-4 shadow-raise">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-2xs font-semibold uppercase tracking-[0.1em] text-muted">
              {isEmployer ? "Работодатель" : "Соискатель"}
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-[-0.01em] text-ink">{user.name}</h2>
            <p className="mt-0.5 text-sm text-muted">
              {user.login} · {user.city}
              {user.verified ? " · проверен" : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isEmployer ? (
              <button
                type="button"
                onClick={onCreate}
                className="inline-flex h-10 items-center gap-2 rounded-tile bg-accent px-3 text-sm font-semibold text-white transition-colors hover:bg-accent-hover active:bg-accent-ink"
              >
                <BriefcaseIcon size={16} />
                Разместить подработку
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onSwitchRole(isEmployer ? "seeker" : "employer")}
              className="inline-flex h-10 items-center rounded-tile border border-line bg-surface px-3 text-sm font-medium text-ink-soft transition-colors hover:border-line-strong hover:bg-sunken"
            >
              {isEmployer ? "Стать соискателем" : "Стать работодателем"}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex h-10 items-center rounded-tile border border-line bg-surface px-3 text-sm font-medium text-ink-soft transition-colors hover:border-line-strong hover:bg-sunken"
            >
              Выйти
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {isEmployer ? (
            <>
              <Stat label="Активных" value={profile.stats.openGigs ?? 0} />
              <Stat label="Закрыто" value={profile.stats.closedGigs ?? 0} />
              <Stat label="Откликов" value={profile.stats.applications ?? 0} />
              <Stat label="Выплат" value={profile.stats.confirmedPayouts} />
            </>
          ) : (
            <>
              <Stat label="Откликов" value={profile.stats.responses ?? 0} />
              <Stat label="Выплат" value={profile.stats.confirmedPayouts} />
              <Stat label="Заработано" value={`${formatMoney(profile.stats.earned ?? 0)} ₽`} />
              <Stat label="Город" value={user.city} />
            </>
          )}
        </div>
      </section>

      <section className="rounded-tile border border-line bg-surface p-4 shadow-raise">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-ink">Уведомления в Telegram</h3>
            <p className="mt-1 text-sm text-muted">
              {telegramStatus?.linked
                ? `Аккаунт привязан${telegramStatus.username ? `: @${telegramStatus.username}` : ""}. Уведомления о новых сменах ${telegramStatus.isActive ? "включены" : "выключены"}.`
                : "Привяжите Telegram, чтобы получать уведомления о подходящих сменах и событиях по откликам."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {telegramStatus?.linked ? (
              <button
                type="button"
                onClick={onRefreshTelegram}
                className="inline-flex h-9 items-center rounded-tile border border-line bg-surface px-3 text-xs font-medium text-ink-soft hover:bg-sunken"
              >
                Обновить статус
              </button>
            ) : (
              <button
                type="button"
                onClick={onCreateTelegramLink}
                disabled={telegramBusy}
                className="inline-flex h-9 items-center rounded-tile bg-accent px-3 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
              >
                {telegramBusy ? "Создаём ссылку…" : "Привязать Telegram"}
              </button>
            )}
          </div>
        </div>
        {telegramLink && !telegramStatus?.linked ? (
          <p className="mt-3 rounded-tile bg-accent-soft px-3 py-2 text-sm text-accent-ink">
            <a href={telegramLink.url} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
              Открыть Telegram для привязки
            </a>
            <span className="mt-1 block text-xs">
              Ссылка действует до {new Date(telegramLink.expiresAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}.
            </span>
          </p>
        ) : null}
        {telegramError ? <p role="alert" className="mt-2 text-xs text-danger">{telegramError}</p> : null}
      </section>

      {isEmployer || employerGigs.length > 0 ? (
        <section className="space-y-3">
          <h3 className="px-1 text-sm font-semibold text-ink">Мои подработки</h3>
          {employerGigs.length === 0 ? (
            <div className="rounded-tile border border-dashed border-line bg-surface p-6 text-center">
              <InboxIcon size={24} className="mx-auto text-muted" />
              <p className="mt-2 text-sm text-ink-soft">Объявлений пока нет.</p>
              <button
                type="button"
                onClick={onCreate}
                className="mt-3 inline-flex h-10 items-center gap-2 rounded-tile bg-accent px-3 text-sm font-semibold text-white hover:bg-accent-hover"
              >
                Разместить первую
              </button>
            </div>
          ) : (
            employerGigs.map((gig) => (
              <article key={gig.id} className="rounded-tile border border-line bg-surface p-4 shadow-raise">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenGig(gig.id)}
                      className="text-left text-base font-semibold leading-snug text-ink underline-offset-4 hover:text-accent hover:underline"
                    >
                      {gig.title}
                    </button>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <PinIcon size={12} /> {gig.place}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ClockIcon size={12} /> {dateLabel(gig.dayOffset)}, {timeRange(gig)}
                      </span>
                      <span className="tnum font-semibold text-ink-soft">
                        {formatMoney(gig.pay)} ₽ {payTypeLabel(gig.payType)}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`rounded-pill px-2 py-0.5 text-2xs font-semibold ${
                        gig.closed ? "bg-sunken text-ink-soft" : "bg-ok-soft text-ok"
                      }`}
                    >
                      {gig.closed ? "Закрыта" : "Набор открыт"}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteGig(gig.id)}
                      aria-label={`Удалить «${gig.title}»`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-tile border border-line text-muted transition-colors hover:border-danger/40 hover:text-danger"
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>
                </div>

                <div className="mt-3 border-t border-line pt-3">
                  {gig.applications.length === 0 ? (
                    <p className="text-xs text-muted">Откликов пока нет{gig.autoCloseOnReply ? " · набор закроется после первого" : ""}.</p>
                  ) : (
                    <ul className="space-y-2">
                      {gig.applications.map((application) => (
                        <li key={application.id} className="rounded-tile bg-sunken/60 px-3 py-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium text-ink">
                              {application.worker.name}
                              <span className="ml-2 text-xs text-muted">{application.worker.login}</span>
                            </p>
                            <span className="text-2xs text-muted">{formatWhen(application.createdAt)}</span>
                          </div>
                          {application.message ? (
                            <p className="mt-1 text-sm leading-relaxed text-ink-soft">{application.message}</p>
                          ) : null}
                          {application.payout ? (
                            <div className="mt-1">
                              <p className={`inline-flex items-center gap-1 text-2xs font-semibold ${
                                application.payout.tooFast ? "text-warn" : "text-ok"
                              }`}>
                                <CheckIcon size={12} />
                                {application.payout.status === "confirmed_by_worker"
                                  ? `Выплата подтверждена · ${formatMoney(application.payout.amount)} ₽`
                                  : `Выплата отмечена · ${formatMoney(application.payout.amount)} ₽`}
                                {application.payout.tooFast ? " · отметка до конца смены" : ""}
                              </p>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onClaimPayout(gig.id, application.worker.id)}
                              className="mt-2 inline-flex h-8 items-center rounded-tile border border-line bg-surface px-2.5 text-xs font-medium text-ink-soft hover:border-accent hover:text-accent"
                            >
                              Отметить смену выполненной и выплаченной
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            ))
          )}
        </section>
      ) : (
        <section className="space-y-3">
          <h3 className="px-1 text-sm font-semibold text-ink">Мои отклики</h3>
          {seekerApplications.length === 0 ? (
            <div className="rounded-tile border border-dashed border-line bg-surface p-6 text-center">
              <InboxIcon size={24} className="mx-auto text-muted" />
              <p className="mt-2 text-sm text-ink-soft">Вы ещё не откликались. Откройте ленту и найдите смену.</p>
            </div>
          ) : (
            seekerApplications.map((application) => (
              <article
                key={application.id}
                className="rounded-tile border border-line bg-surface p-4 shadow-raise"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-2xs font-semibold uppercase tracking-[0.1em] text-muted">
                      {application.gig.employer}
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenGig(application.gig.id)}
                      className="mt-1 text-left text-base font-semibold leading-snug text-ink underline-offset-4 hover:text-accent hover:underline"
                    >
                      {application.gig.title}
                    </button>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <PinIcon size={12} /> {application.gig.place}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ClockIcon size={12} /> {dateLabel(application.gig.dayOffset)}, {timeRange(application.gig)}
                      </span>
                      <span className="tnum font-semibold text-ink-soft">
                        {formatMoney(application.gig.pay)} ₽ {payTypeLabel(application.gig.payType)}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <StatusPill status={application.status} />
                    <span className="text-2xs text-muted">отклик от {formatWhen(application.createdAt)}</span>
                  </div>
                </div>

                {application.message ? (
                  <p className="mt-3 border-l-2 border-line pl-3 text-sm leading-relaxed text-ink-soft">
                    {application.message}
                  </p>
                ) : null}

                <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
                  {application.payout ? (
                    <div className="space-y-1">
                      <p className={`inline-flex items-center gap-1 text-xs font-semibold ${
                        application.payout.tooFast ? "text-warn" : "text-ok"
                      }`}>
                        <CheckIcon size={14} />
                        {application.payout.status === "confirmed_by_worker"
                          ? `Выплата подтверждена · ${formatMoney(application.payout.amount)} ₽`
                          : `Работодатель отметил оплату · ${formatMoney(application.payout.amount)} ₽`}
                      </p>
                      {application.payout.tooFast ? (
                        <p className="text-xs text-warn">Работодатель отметил выплату до окончания расписанной смены.</p>
                      ) : null}
                      {application.payout.status === "claimed_by_employer" ? (
                        <button
                          type="button"
                          onClick={() => onConfirmPayout(application.gig.id)}
                          className="inline-flex h-9 items-center rounded-tile bg-accent px-3 text-xs font-semibold text-white hover:bg-accent-hover"
                        >
                          Подтвердить получение оплаты
                        </button>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-xs text-muted">
                      {application.gig.closed ? "Набор закрыт" : "Ждём ответа работодателя"}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <button
                      type="button"
                      onClick={() => onWithdraw(application.gig.id)}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-tile border border-line bg-surface px-3 text-xs font-medium text-ink-soft transition-colors hover:border-danger/40 hover:text-danger sm:flex-none"
                    >
                      <SendIcon size={14} />
                      Отменить отклик
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenGig(application.gig.id)}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-tile border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-sunken sm:flex-none"
                    >
                      Подробнее
                      <ArrowRightIcon size={14} />
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}

          {profile.stats.confirmedPayouts > 0 ? (
            <p className="px-1 text-xs text-muted">
              Подтверждённых выплат: {profile.stats.confirmedPayouts}{" "}
              {payoutsWord(profile.stats.confirmedPayouts)} ·{" "}
              {plural(profile.stats.responses ?? 0, "отклик", "отклика", "откликов")} всего
            </p>
          ) : null}
        </section>
      )}
    </div>
  );
}
