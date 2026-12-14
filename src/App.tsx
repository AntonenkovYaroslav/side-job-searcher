import { useEffect, useMemo, useRef, useState } from "react";
import type { Gig, Profile, User } from "./types";
import {
  DEFAULT_FILTERS,
  Filters,
  isFilterActive,
  type FilterState,
} from "./components/Filters";
import { GigCard } from "./components/GigCard";
import { GigModal } from "./components/GigModal";
import { CreateGigModal } from "./components/CreateGigModal";
import { AuthModal } from "./components/AuthModal";
import { ProfileView } from "./components/ProfileView";
import { Header, type View } from "./components/Header";
import { ApiError, api, hasApi, type CreateGigInput, type TelegramStatus } from "./lib/api";
import { DEMO_GIGS } from "./data/demoGigs";
import { gigsWord, minutesOf, payPerShift, plural } from "./lib/format";
import { AlertIcon, CheckIcon, ClockIcon, FilterIcon, PinIcon, TargetIcon } from "./components/icons";

type Toast = { id: number; message: string; tone: "ok" | "error" };

function sortGigs(list: Gig[], sort: FilterState["sort"]): Gig[] {
  const bySoonest = (a: Gig, b: Gig) => a.dayOffset - b.dayOffset || minutesOf(a.start) - minutesOf(b.start);
  return [...list].sort((a, b) => {
    if (sort === "pay") return payPerShift(b) - payPerShift(a);
    if (sort === "urgent") {
      if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
      return bySoonest(a, b);
    }
    return bySoonest(a, b);
  });
}

function SkeletonCard() {
  return (
    <div className="rounded-tile border border-line bg-surface p-4 shadow-raise" aria-hidden="true">
      <div className="skeleton h-2.5 w-24 rounded-pill bg-sunken" />
      <div className="skeleton mt-2.5 h-5 w-3/4 rounded-[6px] bg-sunken" />
      <div className="skeleton mt-2 h-3 w-1/2 rounded-[6px] bg-sunken" />
      <div className="mt-3 h-16 rounded-tile bg-sunken/70" />
      <div className="skeleton mt-3 h-3 w-full rounded-[6px] bg-sunken" />
      <div className="skeleton mt-1.5 h-3 w-2/3 rounded-[6px] bg-sunken" />
      <div className="mt-4 flex gap-2">
        <div className="h-10 flex-1 rounded-tile bg-sunken" />
        <div className="h-10 flex-1 rounded-tile bg-sunken" />
      </div>
    </div>
  );
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) return error.detail ?? error.message;
  if (error instanceof Error && error.message) {
    return `${error.name}: ${error.message}`;
  }
  return `Неизвестная ошибка: ${String(error)}`;
}

export default function App() {
  const [view, setView] = useState<View>("feed");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [sheetOpen, setSheetOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingIntent, setPendingIntent] = useState<"create" | null>(null);

  const [gigs, setGigs] = useState<Gig[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [demoReason, setDemoReason] = useState<string | null>(null);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [telegramStatus, setTelegramStatus] = useState<TelegramStatus | null>(null);
  const [telegramLink, setTelegramLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [telegramError, setTelegramError] = useState<string | null>(null);
  const [telegramBusy, setTelegramBusy] = useState(false);

  const [activeGigId, setActiveGigId] = useState<string | null>(null);
  const [quickRespond, setQuickRespond] = useState(false);
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<number | null>(null);

  async function loadGigs() {
    if (!hasApi) {
      setGigs(DEMO_GIGS);
      setLoadError(null);
      setDemoMode(true);
      setDemoReason("Страница отдана без сервера: в разметке нет метки smena-api, поэтому запросы к /api не отправляются.");
      setLoading(false);
      return;
    }
    try {
      const data = await api.listGigs();
      setGigs(data.gigs);
      setLoadError(null);
      setDemoMode(false);
      setDemoReason(null);
    } catch (error) {
      // Бэкенда нет (страница отдана статикой) — показываем демо-набор, а не пустую ленту.
      if (error instanceof ApiError && (error.status === 0 || error.code === "api_unavailable")) {
        setGigs(DEMO_GIGS);
        setLoadError(null);
        setDemoMode(true);
        setDemoReason(describeError(error));
      } else {
        setLoadError(describeError(error));
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadProfile() {
    if (!user) return;
    setProfileLoading(true);
    try {
      const [data, status] = await Promise.all([api.profile(), api.telegramStatus()]);
      setProfile(data);
      setTelegramStatus(status);
      setProfileError(null);
    } catch (error) {
      setProfileError(describeError(error));
    } finally {
      setProfileLoading(false);
    }
  }

  async function handleCreateTelegramLink() {
    setTelegramBusy(true);
    setTelegramError(null);
    try {
      const link = await api.createTelegramLink();
      setTelegramLink(link);
    } catch (error) {
      setTelegramError(describeError(error));
    } finally {
      setTelegramBusy(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (hasApi) {
        try {
          const { user: current } = await api.session();
          if (!cancelled && current) setUser(current);
        } catch {
          // Гость: лента остаётся доступной.
        }
      }
      if (!cancelled) await loadGigs();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (view === "profile" && user) void loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, user]);

  useEffect(() => {
    if (!toast) return;
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, [toast]);

  const closedTotal = useMemo(() => gigs.filter((gig) => gig.closed).length, [gigs]);
  /** Закрытые наборы, которые лента скрывает: без моего отклика. Свои отклики всегда на виду. */
  const closedHidden = useMemo(
    () => gigs.filter((gig) => gig.closed && !gig.responded).length,
    [gigs],
  );
  const cities = useMemo(
    () => [...new Set(gigs.map((gig) => gig.city.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru")),
    [gigs],
  );

  const filteredGigs = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = gigs.filter((gig) => {
      if (filters.city !== "any" && gig.city !== filters.city) return false;
      if (filters.category !== "any" && gig.category !== filters.category) return false;
      if (filters.response === "yes" && !gig.responded) return false;
      if (filters.response === "none" && gig.responded) return false;
      if (!filters.showClosed && gig.closed && !gig.responded) return false;
      if (filters.format !== "any" && gig.format !== filters.format) return false;
      if (filters.noExperience && !gig.noExperience) return false;
      if (filters.sameDayPay && !gig.sameDayPay) return false;
      if (filters.payFrom !== null && payPerShift(gig) < filters.payFrom) return false;
      if (needle) {
        const haystack = [
          gig.title,
          gig.city,
          gig.place,
          gig.area,
          gig.summary,
          gig.description,
          gig.employer.name,
          ...gig.tags,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
    return sortGigs(list, filters.sort);
  }, [gigs, filters, query]);

  const activeGig = activeGigId ? gigs.find((gig) => gig.id === activeGigId) ?? null : null;
  const responseCount =
    user?.role === "employer"
      ? gigs.filter((gig) => gig.isOwner).reduce((sum, gig) => sum + gig.applicationsCount, 0)
      : gigs.filter((gig) => gig.responded).length;
  const todayCount = gigs.filter((gig) => gig.dayOffset === 0).length;
  const remoteCount = gigs.filter((gig) => gig.format === "remote").length;
  const filtersActive = isFilterActive(filters);

  const stats = useMemo(
    () => [
      { icon: <TargetIcon size={15} />, label: `${gigs.length} ${gigsWord(gigs.length)}` },
      { icon: <ClockIcon size={15} />, label: `${todayCount} ${plural(todayCount, "смена", "смены", "смен")} сегодня` },
      { icon: <PinIcon size={15} />, label: `${remoteCount} удалённо` },
    ],
    [gigs.length, todayCount, remoteCount],
  );

  function showToast(message: string, tone: Toast["tone"] = "ok") {
    setToast({ id: Date.now(), message, tone });
  }

  function replaceGig(next: Gig) {
    setGigs((prev) => prev.map((gig) => (gig.id === next.id ? next : gig)));
  }

  function changeFilters(patch: Partial<FilterState>) {
    setFilters((prev) => ({ ...prev, ...patch }));
  }

  function requireAuth() {
    if (!hasApi) {
      showToast("Демо-режим: вход и отклики работают только при запущенном сервере", "error");
      return;
    }
    setAuthOpen(true);
  }

  function handleAuthenticated(nextUser: User) {
    setUser(nextUser);
    setAuthOpen(false);
    setProfile(null);
    void loadGigs();
    if (pendingIntent === "create" && nextUser.role === "employer") setCreating(true);
    setPendingIntent(null);
    showToast(
      pendingIntent === "create" && nextUser.role === "seeker"
        ? "Размещать подработки может только работодатель — смените роль в профиле"
        : `Вы вошли как ${nextUser.name}`,
      pendingIntent === "create" && nextUser.role === "seeker" ? "error" : "ok",
    );
  }

  async function handleSwitchRole(role: User["role"]) {
    try {
      const { user: nextUser } = await api.switchRole(role);
      setUser(nextUser);
      setProfile(null);
      if (view === "profile") void loadProfile();
      showToast(
        role === "employer"
          ? "Теперь вы работодатель — можно размещать подработки"
          : "Теперь вы соискатель — можно откликаться на подработки",
      );
    } catch (error) {
      showToast(describeError(error), "error");
    }
  }

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // Сессия могла истечь — локальное состояние всё равно сбрасываем.
    }
    setUser(null);
    setProfile(null);
    setView("feed");
    setActiveGigId(null);
    await loadGigs();
    showToast("Вы вышли из аккаунта");
  }

  async function handleRespond(gigId: string, message: string) {
    try {
      const { gig } = await api.apply(gigId, message);
      replaceGig(gig);
      showToast(
        gig.closed
          ? "Отклик отправлен. Набор закрыт — исполнитель найден"
          : "Отклик отправлен — работодатель его увидит",
      );
      if (view === "profile") void loadProfile();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        requireAuth();
        return;
      }
      showToast(describeError(error), "error");
    }
  }

  async function handleWithdraw(gigId: string) {
    try {
      const { gig } = await api.withdraw(gigId);
      replaceGig(gig);
      showToast(gig.autoCloseOnReply ? "Отклик отменён — набор снова открыт" : "Отклик отменён");
      if (view === "profile") void loadProfile();
    } catch (error) {
      showToast(describeError(error), "error");
    }
  }

  async function handleClaimPayout(gigId: string, workerId: number) {
    try {
      await api.claimPayout(gigId, workerId);
      await loadProfile();
      showToast("Смена отмечена выполненной и выплаченной — ждём подтверждения исполнителя");
    } catch (error) {
      showToast(describeError(error), "error");
    }
  }

  async function handleConfirmPayout(gigId: string) {
    try {
      await api.confirmPayout(gigId);
      await loadProfile();
      showToast("Получение выплаты подтверждено");
    } catch (error) {
      showToast(describeError(error), "error");
    }
  }

  async function handleCreate(input: CreateGigInput) {
    if (!user || user.role === "seeker") {
      setCreating(false);
      showToast("Размещать подработки может только работодатель", "error");
      return;
    }
    const { gig } = await api.createGig(input);
    setGigs((prev) => [gig, ...prev]);
    setCreating(false);
    setView("feed");
    setQuery("");
    setFilters(DEFAULT_FILTERS);
    window.scrollTo({ top: 0, behavior: "auto" });
    showToast("Объявление опубликовано — оно есть в ленте");
  }

  async function handleDeleteGig(gigId: string) {
    try {
      await api.deleteGig(gigId);
      setGigs((prev) => prev.filter((gig) => gig.id !== gigId));
      setActiveGigId(null);
      void loadProfile();
      showToast("Объявление удалено");
    } catch (error) {
      showToast(describeError(error), "error");
    }
  }

  function openGig(gig: Gig, focusForm = false) {
    setQuickRespond(focusForm);
    setActiveGigId(gig.id);
  }

  function resetAll() {
    setQuery("");
    setFilters(DEFAULT_FILTERS);
  }

  function changeView(next: View) {
    if (next === "profile" && !user) {
      requireAuth();
      return;
    }
    setView(next);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function openCreate() {
    if (!hasApi) {
      showToast("Демо-режим: публикация работает только при запущенном сервере", "error");
      return;
    }
    if (user?.role === "seeker") {
      showToast("Размещать подработки может только работодатель", "error");
      return;
    }
    if (!user) {
      setPendingIntent("create");
      setAuthOpen(true);
      return;
    }
    setCreating(true);
  }

  const resultsLabel = `Найдено ${filteredGigs.length} ${gigsWord(filteredGigs.length)}`;

  return (
    <div className="min-h-dvh bg-canvas">
      <a
        href="#feed"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-tile focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:text-white"
      >
        Перейти к подработкам
      </a>

      <Header
        query={query}
        onQueryChange={setQuery}
        view={view}
        onViewChange={changeView}
        responseCount={responseCount}
        feedCount={gigs.length}
        onCreate={openCreate}
        user={user}
        onLogin={() => setAuthOpen(true)}
      />

      <main id="feed" className="mx-auto w-full max-w-[1280px] px-4 pb-16 pt-5 sm:px-6 lg:pt-6">
        {view === "feed" ? (
          <div className="lg:grid lg:grid-cols-[264px_minmax(0,1fr)] lg:items-start lg:gap-6">
            <Filters
              variant="aside"
              value={filters}
              onChange={changeFilters}
              onReset={() => setFilters(DEFAULT_FILTERS)}
              resultCount={filteredGigs.length}
              closedCount={closedTotal}
              cities={cities}
            />

            <div>
              <div className="flex flex-col gap-3 border-b border-line pb-4">
                <div>
                  <p className="text-2xs font-semibold uppercase tracking-[0.16em] text-accent-ink">
                    Подработки рядом · {gigs.length} {gigsWord(gigs.length)} сегодня и на неделе
                  </p>
                  <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-ink">
                    Смена на сегодня — отклик в один клик
                  </h1>
                  <p className="mt-1 max-w-[62ch] text-sm leading-relaxed text-muted">
                    Фильтруйте по оплате, формату и опыту. Ставка, район и время видны сразу, без перехода в
                    карточку.
                  </p>
                </div>
                <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-soft">
                  {stats.map((stat) => (
                    <li key={stat.label} className="inline-flex items-center gap-1.5">
                      <span className="text-muted">{stat.icon}</span>
                      {stat.label}
                    </li>
                  ))}
                </ul>
              </div>

              {demoMode ? (
                <div
                  role="status"
                  className="mt-4 flex flex-wrap items-center gap-2 rounded-tile border border-warn/40 bg-warn-soft px-3 py-2.5 text-sm text-ink"
                >
                  <span className="text-warn">
                    <AlertIcon size={16} />
                  </span>
                  <p className="min-w-0 flex-1">
                    Демо-режим: сервер недоступен, показаны демонстрационные подработки. Вход, отклики
                    и публикация работают только при запущенном сервере (<code>npm start</code>).
                    {demoReason ? (
                      <span className="mt-1 block break-words text-xs text-ink-soft">{demoReason}</span>
                    ) : null}
                  </p>
                </div>
              ) : null}

              {loadError ? (
                <div
                  role="alert"
                  className="mt-4 flex flex-wrap items-center gap-2 rounded-tile border border-danger/30 bg-danger-soft px-3 py-2.5 text-sm text-ink"
                >
                  <span className="text-danger">
                    <AlertIcon size={16} />
                  </span>
                  <p className="min-w-0 flex-1">{loadError}</p>
                  <button
                    type="button"
                    onClick={() => void loadGigs()}
                    className="h-9 rounded-tile border border-danger/30 bg-surface px-3 text-xs font-semibold text-danger transition-colors hover:bg-danger-soft"
                  >
                    Повторить
                  </button>
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <p className="tnum text-sm text-muted" aria-live="polite">
                  {resultsLabel}
                  {query.trim() ? (
                    <span>
                      {" "}
                      по запросу <span className="font-medium text-ink">«{query.trim()}»</span>
                    </span>
                  ) : null}
                </p>
                <div className="flex items-center gap-2">
                  {!filters.showClosed && closedHidden > 0 ? (
                    <button
                      type="button"
                      onClick={() => changeFilters({ showClosed: true })}
                      className="h-10 rounded-tile px-2 text-xs font-medium text-ink-soft underline-offset-2 hover:text-ink hover:underline"
                    >
                      Скрыто закрытых: {closedHidden} — показать
                    </button>
                  ) : null}
                  {filtersActive ? (
                    <button
                      type="button"
                      onClick={() => setFilters(DEFAULT_FILTERS)}
                      className="h-10 rounded-tile px-2 text-xs font-medium text-accent underline-offset-2 hover:underline"
                    >
                      Сбросить фильтры
                    </button>
                  ) : null}
                  <button
                    type="button"
                    id="open-filters"
                    onClick={() => setSheetOpen(true)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-tile border border-line bg-surface px-3 text-sm font-medium text-ink-soft shadow-raise transition-colors hover:border-line-strong hover:bg-sunken lg:hidden"
                  >
                    <FilterIcon size={16} />
                    Фильтры
                    {filtersActive ? <span className="h-1.5 w-1.5 rounded-pill bg-accent" /> : null}
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="mt-4 grid gap-3 min-[1180px]:grid-cols-2" aria-busy="true">
                  {Array.from({ length: 4 }, (_, index) => (
                    <SkeletonCard key={index} />
                  ))}
                  <span className="sr-only">Загружаем подработки</span>
                </div>
              ) : filteredGigs.length === 0 ? (
                <div className="mt-4 flex flex-col items-center rounded-tile border border-dashed border-line-strong bg-surface/60 px-6 py-12 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-tile bg-sunken text-muted">
                    <FilterIcon size={22} />
                  </span>
                  <p className="mt-3 text-base font-semibold text-ink">Ничего не нашлось</p>
                  <p className="mt-1 max-w-[42ch] text-sm leading-relaxed text-muted">
                    {query.trim()
                      ? "Попробуйте другое слово — мы ищем по названию, работодателю, району и тегам."
                      : "Слишком узкие условия. Уберите фильтр или снизьте сумму «оплата от»."}
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {closedHidden > 0 && !filters.showClosed ? (
                      <button
                        type="button"
                        onClick={() => changeFilters({ showClosed: true })}
                        className="inline-flex h-11 items-center rounded-tile border border-line bg-surface px-4 text-sm font-medium text-ink-soft transition-colors hover:border-line-strong hover:bg-sunken"
                      >
                        Показать закрытые ({closedHidden})
                      </button>
                    ) : null}
                    {query.trim() ? (
                      <button
                        type="button"
                        onClick={() => setQuery("")}
                        className="inline-flex h-11 items-center rounded-tile border border-line bg-surface px-4 text-sm font-medium text-ink-soft transition-colors hover:border-line-strong hover:bg-sunken"
                      >
                        Очистить поиск
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={resetAll}
                      className="inline-flex h-11 items-center rounded-tile bg-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-hover active:bg-accent-ink"
                    >
                      Сбросить фильтры
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 grid gap-3 min-[1180px]:grid-cols-2">
                  {filteredGigs.map((gig) => (
                    <GigCard
                      key={gig.id}
                      gig={gig}
                      onOpen={() => openGig(gig)}
                      onQuickRespond={() => openGig(gig, true)}
                    />
                  ))}
                </div>
              )}

              <p className="mt-6 border-t border-line pt-4 text-xs leading-relaxed text-muted">
                Прототип сервиса «Смена». Данные хранятся на локальном сервере в SQLite. Демо-вход:
                seeker@demo.ru или employer@demo.ru, пароль 123456.
              </p>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
              <div>
                <p className="text-2xs font-semibold uppercase tracking-[0.16em] text-accent-ink">Личный кабинет</p>
                <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-ink">
                  {user?.role === "employer" ? "Ваши подработки" : "Ваши отклики"}
                </h1>
              </div>
              <button
                type="button"
                onClick={() => changeView("feed")}
                className="inline-flex h-10 items-center rounded-tile border border-line bg-surface px-3 text-sm font-medium text-ink-soft transition-colors hover:border-line-strong hover:bg-sunken"
              >
                Вернуться в ленту
              </button>
            </div>
            <div className="mt-5">
              {user ? (
                <ProfileView
                  user={user}
                  profile={profile}
                  loading={profileLoading}
                  error={profileError}
                  onOpenGig={(gigId) => {
                    const gig = gigs.find((item) => item.id === gigId);
                    if (gig) openGig(gig);
                  }}
                  onWithdraw={(gigId) => void handleWithdraw(gigId)}
                  onClaimPayout={(gigId, workerId) => void handleClaimPayout(gigId, workerId)}
                  onConfirmPayout={(gigId) => void handleConfirmPayout(gigId)}
                  onDeleteGig={(gigId) => void handleDeleteGig(gigId)}
                  onCreate={openCreate}
                  onRetry={() => void loadProfile()}
                  onLogout={() => void handleLogout()}
                  onSwitchRole={(role) => void handleSwitchRole(role)}
                  telegramStatus={telegramStatus}
                  telegramLink={telegramLink}
                  telegramError={telegramError}
                  telegramBusy={telegramBusy}
                  onCreateTelegramLink={() => void handleCreateTelegramLink()}
                  onRefreshTelegram={() => void loadProfile()}
                />
              ) : null}
            </div>
          </div>
        )}
      </main>

      <Filters
        variant="sheet"
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        value={filters}
        onChange={changeFilters}
        onReset={() => setFilters(DEFAULT_FILTERS)}
        resultCount={filteredGigs.length}
        closedCount={closedTotal}
        cities={cities}
      />

      {activeGig ? (
        <GigModal
          key={activeGig.id}
          gig={activeGig}
          user={user}
          autoFocusForm={quickRespond}
          onClose={() => setActiveGigId(null)}
          onRespond={(gigId, message) => void handleRespond(gigId, message)}
          onWithdraw={(gigId) => void handleWithdraw(gigId)}
          onRequireAuth={() => requireAuth()}
        />
      ) : null}

      {creating && user?.role !== "seeker" ? (
        <CreateGigModal onClose={() => setCreating(false)} onCreate={handleCreate} />
      ) : null}

      {authOpen ? (
        <AuthModal onClose={() => setAuthOpen(false)} onAuthenticated={handleAuthenticated} />
      ) : null}

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="anim-rise fixed inset-x-4 bottom-4 z-[60] mx-auto flex max-w-md items-start gap-2 rounded-tile border border-ink/10 bg-ink px-3.5 py-3 text-sm text-white shadow-lift sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2"
        >
          <span className={`mt-0.5 shrink-0 ${toast.tone === "ok" ? "text-[#8ed0ab]" : "text-[#f2a9a0]"}`}>
            {toast.tone === "ok" ? <CheckIcon size={16} /> : <AlertIcon size={16} />}
          </span>
          <p className="flex-1 leading-snug">{toast.message}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Закрыть уведомление"
            className="shrink-0 rounded-[6px] px-1 text-white/70 hover:text-white"
          >
            ✕
          </button>
        </div>
      ) : null}
    </div>
  );
}
