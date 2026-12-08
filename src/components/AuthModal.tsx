import { useState, type FormEvent } from "react";
import { ApiError, api } from "../lib/api";
import type { Role, User } from "../types";
import { Modal } from "./Modal";
import { CheckIcon } from "./icons";

type AuthModalProps = {
  onClose: () => void;
  onAuthenticated: (user: User) => void;
};

type Mode = "login" | "register";
type FieldErrors = Partial<Record<"name" | "login" | "password" | "role" | "form", string>>;

const DEMO_PASSWORD = "123456";

function fieldClass(hasError: boolean): string {
  return `h-11 w-full rounded-tile border bg-surface px-3 text-sm text-ink placeholder:text-muted/80 focus:outline-none ${
    hasError ? "border-danger focus:border-danger" : "border-line hover:border-line-strong focus:border-accent"
  }`;
}

export function AuthModal({ onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("seeker");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  // Браузер подставляет сохранённые логин и пароль от другого аккаунта прямо в поля.
  // Readonly-поля Chrome не автозаполняет: снимаем блокировку при первом фокусе.
  const [locked, setLocked] = useState(true);

  function switchMode(next: Mode) {
    setMode(next);
    setErrors({});
  }

  async function submit(credentials: { login: string; password: string }) {
    setBusy(true);
    setErrors({});
    try {
      const result =
        mode === "login"
          ? await api.login(credentials)
          : await api.register({ ...credentials, name: name.trim(), role, city: "Москва" });
      onAuthenticated(result.user);
    } catch (error) {
      if (error instanceof ApiError) {
        const details = (error.details ?? {}) as FieldErrors;
        setErrors({ ...details, form: error.message });
      } else {
        setErrors({ form: "Не удалось войти. Попробуйте ещё раз." });
      }
      setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: FieldErrors = {};
    if (mode === "register" && name.trim().length < 2) next.name = "Как вас зовут? Минимум 2 символа.";
    if (login.trim().length < 3) next.login = "Логин от 3 символов: почта или ник.";
    if (password.length < 6) next.password = "Пароль от 6 символов.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    void submit({ login: login.trim(), password });
  }

  async function demoLogin(demoRole: Role) {
    const demoLogin = demoRole === "employer" ? "employer@demo.ru" : "seeker@demo.ru";
    setLogin(demoLogin);
    setPassword(DEMO_PASSWORD);
    await submit({ login: demoLogin, password: DEMO_PASSWORD });
  }

  return (
    <Modal
      title={mode === "login" ? "Вход в аккаунт" : "Новый аккаунт"}
      eyebrow={mode === "login" ? "С возвращением" : "Регистрация"}
      onClose={onClose}
      size="md"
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
            form="auth-form"
            disabled={busy}
            className="inline-flex h-11 flex-[1.4] items-center justify-center gap-2 rounded-tile bg-accent text-sm font-semibold text-white transition-colors hover:bg-accent-hover active:bg-accent-ink disabled:opacity-60"
          >
            {busy ? "Проверяем…" : mode === "login" ? "Войти" : "Создать аккаунт"}
          </button>
        </div>
      }
    >
      <div role="tablist" aria-label="Вход или регистрация" className="mb-4 grid grid-cols-2 gap-1 rounded-tile bg-sunken p-1">
        {(
          [
            { value: "login", label: "Вход" },
            { value: "register", label: "Регистрация" },
          ] as { value: Mode; label: string }[]
        ).map((option) => (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={mode === option.value}
            onClick={() => switchMode(option.value)}
            className={`h-9 rounded-[7px] text-sm font-medium transition-colors ${
              mode === option.value ? "bg-surface text-ink shadow-raise" : "text-muted hover:text-ink"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <form id="auth-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {mode === "register" ? (
          <>
            <fieldset>
              <legend className="mb-1 block text-xs font-medium text-ink-soft">Я</legend>
              <div className="grid grid-cols-2 gap-1 rounded-tile bg-sunken p-1">
                {(
                  [
                    { value: "seeker", label: "Ищу подработку" },
                    { value: "employer", label: "Ищу исполнителя" },
                  ] as { value: Role; label: string }[]
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={role === option.value}
                    onClick={() => setRole(option.value)}
                    className={`h-9 rounded-[7px] text-xs font-medium transition-colors ${
                      role === option.value ? "bg-surface text-ink shadow-raise" : "text-muted hover:text-ink"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor="auth-name" className="mb-1 block text-xs font-medium text-ink-soft">
                Имя или название компании <span className="text-danger">*</span>
              </label>
              <input
                id="auth-name"
                value={name}
                data-autofocus="true"
                onChange={(event) => setName(event.target.value)}
                placeholder="Алексей Смирнов"
                aria-invalid={errors.name ? "true" : undefined}
                className={fieldClass(Boolean(errors.name))}
              />
              {errors.name ? <p role="alert" className="mt-1 text-xs text-danger">{errors.name}</p> : null}
            </div>
          </>
        ) : null}

        <div>
          <label htmlFor="auth-login" className="mb-1 block text-xs font-medium text-ink-soft">
            Логин (почта) <span className="text-danger">*</span>
          </label>
          <input
            id="auth-login"
            value={login}
            readOnly={locked}
            onFocus={() => setLocked(false)}
            data-autofocus={mode === "login" ? "true" : undefined}
            autoComplete="off"
            onChange={(event) => setLogin(event.target.value)}
            placeholder="you@example.ru"
            aria-invalid={errors.login ? "true" : undefined}
            className={fieldClass(Boolean(errors.login))}
          />
          {errors.login ? <p role="alert" className="mt-1 text-xs text-danger">{errors.login}</p> : null}
        </div>

        <div>
          <label htmlFor="auth-password" className="mb-1 block text-xs font-medium text-ink-soft">
            Пароль <span className="text-danger">*</span>
          </label>
          <input
            id="auth-password"
            type="password"
            value={password}
            readOnly={locked}
            onFocus={() => setLocked(false)}
            autoComplete="new-password"
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Минимум 6 символов"
            aria-invalid={errors.password ? "true" : undefined}
            className={fieldClass(Boolean(errors.password))}
          />
          {errors.password ? <p role="alert" className="mt-1 text-xs text-danger">{errors.password}</p> : null}
        </div>

        {errors.form ? (
          <p role="alert" className="rounded-tile border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger">
            {errors.form}
          </p>
        ) : null}
      </form>

      <div className="mt-5 rounded-tile border border-line bg-canvas/70 p-3">
        <p className="text-2xs font-semibold uppercase tracking-[0.1em] text-muted">Демо-доступ</p>
        <p className="mt-1 text-xs leading-relaxed text-ink-soft">
          Пароль {DEMO_PASSWORD}. Данные живут в локальной SQLite, аккаунты уже созданы.
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void demoLogin("seeker")}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-tile border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-sunken disabled:opacity-60"
          >
            <CheckIcon size={14} />
            Войти как соискатель
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void demoLogin("employer")}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-tile border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-sunken disabled:opacity-60"
          >
            <CheckIcon size={14} />
            Войти как работодатель
          </button>
        </div>
      </div>
    </Modal>
  );
}
