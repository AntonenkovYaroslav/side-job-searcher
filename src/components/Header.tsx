import { CloseIcon, ListIcon, PlusIcon, SearchIcon, SendIcon } from "./icons";
import type { User } from "../types";

export type View = "feed" | "profile";

type HeaderProps = {
  query: string;
  onQueryChange: (value: string) => void;
  view: View;
  onViewChange: (view: View) => void;
  responseCount: number;
  feedCount: number;
  onCreate: () => void;
  user: User | null;
  onLogin: () => void;
};

export function Header({
  query,
  onQueryChange,
  view,
  onViewChange,
  responseCount,
  feedCount,
  onCreate,
  user,
  onLogin,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 isolate border-b border-line bg-surface">
      <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3 sm:h-16 sm:flex-nowrap sm:gap-5 sm:py-0">
          <a
            href="#feed"
            className="flex shrink-0 items-center gap-2.5 rounded-tile focus-visible:outline-offset-4"
            aria-label="Смена — на главную"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-tile bg-accent text-lg font-bold leading-none text-white shadow-[inset_0_-2px_0_rgb(0_0_0/0.15)]">
              С
            </span>
            <span className="leading-tight">
              <span className="block text-lg font-semibold tracking-[-0.02em] text-ink">Смена</span>
              <span className="mt-1.5 hidden text-2xs uppercase tracking-[0.16em] text-muted sm:block">
                разовые смены
              </span>
            </span>
          </a>

          <div className="order-3 w-full sm:order-none sm:w-auto sm:flex-1 sm:max-w-[440px]">
            <label htmlFor="search" className="sr-only">
              Поиск по подработкам
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
                <SearchIcon size={18} />
              </span>
              <input
                id="search"
                type="text"
                value={query}
                onChange={(event) => onQueryChange(event.target.value)}
                placeholder="Курьер, склад, Хамовники…"
                autoComplete="off"
                className="h-11 w-full rounded-tile border border-line bg-canvas/70 pl-10 pr-10 text-sm text-ink placeholder:text-muted/80 transition-colors hover:border-line-strong focus:border-accent focus:bg-surface focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => onQueryChange("")}
                  aria-label="Очистить поиск"
                  className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-sunken hover:text-ink"
                >
                  <CloseIcon size={16} />
                </button>
              ) : null}
            </div>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            {user ? (
              <button
                type="button"
                onClick={() => onViewChange("profile")}
                aria-label={`Профиль: ${user.name}`}
                aria-current={view === "profile" ? "true" : undefined}
                className="inline-flex h-11 max-w-[180px] items-center gap-2 rounded-tile border border-line bg-surface px-2.5 text-sm text-ink-soft transition-colors hover:border-line-strong hover:bg-sunken"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-accent-soft text-xs font-semibold uppercase text-accent-ink">
                  {user.name.trim().charAt(0)}
                </span>
                <span className="hidden truncate font-medium text-ink sm:inline">{user.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onLogin}
                className="inline-flex h-11 items-center gap-2 rounded-tile border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-sunken"
              >
                <SendIcon size={16} className="text-muted" />
                <span>Войти</span>
              </button>
            )}

            {user?.role !== "seeker" ? (
              <button
                type="button"
                onClick={onCreate}
                aria-label="Разместить подработку"
                className="inline-flex h-11 items-center gap-2 rounded-tile bg-accent px-3 text-sm font-semibold text-white transition-colors hover:bg-accent-hover active:bg-accent-ink sm:px-4"
              >
                <PlusIcon size={18} />
                <span className="hidden sm:inline">Разместить подработку</span>
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-line py-2">
          <div
            role="tablist"
            aria-label="Разделы"
            className="flex items-center gap-1 rounded-tile bg-sunken p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "feed"}
              onClick={() => onViewChange("feed")}
              className={`inline-flex h-9 items-center gap-2 rounded-[8px] px-3 text-sm font-medium transition-colors ${
                view === "feed"
                  ? "bg-surface text-ink shadow-raise"
                  : "text-muted hover:text-ink"
              }`}
            >
              <ListIcon size={16} />
              <span>Лента</span>
              <span className="tnum text-xs text-muted">{feedCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "profile"}
              onClick={() => onViewChange("profile")}
              className={`inline-flex h-9 items-center gap-2 rounded-[8px] px-3 text-sm font-medium transition-colors ${
                view === "profile"
                  ? "bg-surface text-ink shadow-raise"
                  : "text-muted hover:text-ink"
              }`}
            >
              <SendIcon size={16} />
              <span>{user?.role === "employer" ? "Мои подработки" : "Мои отклики"}</span>
              {responseCount > 0 ? (
                <span className="tnum rounded-pill bg-accent-soft px-1.5 text-xs font-semibold text-accent-ink">
                  {responseCount}
                </span>
              ) : null}
            </button>
          </div>
          <p className="hidden text-xs text-muted lg:block">
            Работодатели отвечают в среднем за 12 минут
          </p>
        </div>
      </div>
    </header>
  );
}
