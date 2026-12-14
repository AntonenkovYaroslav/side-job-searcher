import type { Gig, Payout, Profile, PayType, Role, User, WorkCategory, WorkFormat } from "../types";

export class ApiError extends Error {
  status: number;
  code: string;
  details: Record<string, string> | null;
  /** Что именно произошло: метод, адрес, код ответа и фрагмент тела. */
  detail: string | null;

  constructor(
    status: number,
    code: string,
    message: string,
    details: Record<string, string> | null,
    detail: string | null = null,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.detail = detail;
  }
}

const TOKEN_KEY = "smena.token";

/**
 * Токен дублирует cookie: в превью приложение открыто во фрейме, и браузер
 * не отправляет такие cookie, поэтому сессия терялась сразу после входа.
 */
function readToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeToken(token: string | null) {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Приватный режим: остаётся cookie.
  }
}

/**
 * Живой API есть только там, где страницу отдал Express-сервер (он вставляет метку
 * в <head>). Статический хостинг метки не даёт: страница сразу работает на демо-данных
 * и не делает запросов к /api, которые упирались бы в 404.
 */
export const hasApi =
  typeof document !== "undefined" && document.querySelector('meta[name="smena-api"]') !== null;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function send(path: string, init: RequestInit, token: string | null): Promise<Response> {
  return fetch(`/api${path}`, {
    credentials: "include",
    // API всегда свежий: без этого браузер может отдать 304 без тела.
    cache: "no-store",
    ...init,
    headers: {
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
}

const API_DOWN =
  "Похоже, сервер подработок не запущен по этому адресу: страницу отдаёт статический хостинг, а Express с /api нет. Запустите npm start — без бэкенда страница показывает демонстрационные подработки.";

const PROXY_DOWN =
  "Прокси или хостинг не смог достучаться до Express-сервера: процесс npm start упал или ещё перезапускается. Проверьте его логи и повторите.";


/** Читаемый фрагмент тела ответа: чтобы было видно, чем именно ответил сервер. */
function snippet(text: string, limit = 160): string {
  const plain = text
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return "";
  return plain.length > limit ? `${plain.slice(0, limit)}…` : plain;
}

const STATUS_HINTS: Record<number, string> = {
  400: "сервер не принял данные запроса",
  401: "сессия истекла — нужно войти заново",
  403: "действие запрещено для вашей роли",
  404: "такого адреса на сервере нет",
  405: "этот метод запроса сервер не разрешает",
  409: "данные на сервере уже изменились — обновите страницу",
  413: "запрос слишком большой",
  422: "сервер отклонил данные формы",
  429: "слишком много запросов — попробуйте позже",
  500: "внутренняя ошибка на сервере",
  502: "прокси не смог получить ответ от сервера приложения",
  503: "сервер приложения недоступен или перезапускается",
  504: "сервер приложения не ответил вовремя",
};

/** Собирает конкретный текст ошибки вместо общего «не удалось выполнить запрос». */
function describeFailure(
  request: string,
  response: Response,
  text: string,
): { code: string; message: string } {
  const status = `${response.status}${response.statusText ? ` ${response.statusText}` : ""}`;
  const contentType = response.headers.get("content-type")?.split(";")[0]?.trim() || "без content-type";
  const hint = STATUS_HINTS[response.status] ?? "неожиданный ответ сервера";
  const body = snippet(text);
  const detail = `${request} → ${status}: ${hint}.`;
  const parts = [detail];
  if (body) parts.push(`Ответ сервера (${contentType}): «${body}».`);
  else if (contentType.includes("html")) parts.push(`Тело ответа — HTML вместо JSON (${contentType}).`);

  // HTML вместо JSON по адресу /api: страницу отдал статический хостинг или прокси без бэкенда.
  const htmlInsteadOfJson = contentType.includes("html") && !body.trimStart().startsWith("{");
  if (htmlInsteadOfJson && response.status === 404) {
    return { code: "api_unavailable", message: `${detail} ${API_DOWN}` };
  }
  if (htmlInsteadOfJson && [501, 502, 503, 504].includes(response.status)) {
    return { code: "api_unavailable", message: `${detail} ${PROXY_DOWN}` };
  }
  return { code: "unknown_error", message: parts.join(" ") };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = readToken();
  const canRetry = (init.method ?? "GET").toUpperCase() === "GET" && !init.signal;
  let response: Response | null = null;
  let networkError: unknown = null;

  // Первый запрос может совпасть с холодным стартом сервера — повторяем чтение один раз.
  for (let attempt = 0; attempt < (canRetry ? 2 : 1); attempt += 1) {
    try {
      response = await send(path, init, token);
      networkError = null;
      break;
    } catch (error) {
      networkError = error;
      if (attempt === 0) await sleep(400);
    }
  }

  if (!response) {
    const method = (init.method ?? "GET").toUpperCase();
    const reason = networkError instanceof Error && networkError.message ? ` (${networkError.message})` : "";
    throw new ApiError(
      0,
      "network_error",
      `${method} /api${path} → запрос не дошёл до сервера${reason}. Проверьте, что сервер запущен и соединение не блокируется.`,
      null,
      `${method} /api${path} → сеть недоступна${reason}.`,
    );
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string; details?: Record<string, string> } })
      ?.error;
    const method = (init.method ?? "GET").toUpperCase();
    if (error?.message) {
      throw new ApiError(
        response.status,
        error.code ?? "unknown_error",
        error.message,
        error.details ?? null,
        describeFailure(`${method} /api${path}`, response, text).message,
      );
    }
    // Сервер ответил не по формату: показываем код, тип ответа и фрагмент тела.
    const failure = describeFailure(`${method} /api${path}`, response, text);
    throw new ApiError(response.status, failure.code, failure.message, null, failure.message);
  }

  return payload as T;
}

export interface Credentials {
  login: string;
  password: string;
}

export interface RegistrationInput extends Credentials {
  name: string;
  role: Role;
  city?: string;
}

export interface CreateGigInput {
  title: string;
  pay: number;
  payType: PayType;
  category: WorkCategory;
  format: WorkFormat;
  place: string;
  area?: string;
  city?: string;
  date?: string;
  workersNeeded?: number;
  peopleNeeded?: number;
  paymentTerms?: string;
  transportConditions?: string;
  accessConditions?: string;
  dayOffset?: number;
  start: string;
  end: string;
  schedule: string;
  summary?: string;
  description: string;
  requirements?: string[];
  tags?: string[];
  urgent?: boolean;
  noExperience?: boolean;
  sameDayPay?: boolean;
  autoCloseOnReply?: boolean;
  contactName?: string;
  contactPhone?: string;
  contactNote?: string;
}

export interface LocationSuggestion {
  label: string;
  place: string;
  area: string;
  city: string;
}

export interface TelegramStatus {
  linked: boolean;
  username: string;
  isActive: boolean;
  city: string;
  category: string;
  minPay: number;
}

export const api = {
  /** Гостевая проверка сессии: всегда 200, без ошибки в консоли браузера. */
  session(): Promise<{ user: User | null }> {
    return request<{ user: User | null }>("/auth/session");
  },

  async me(): Promise<User | null> {
    try {
      const data = await request<{ user: User }>("/auth/me");
      return data.user;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },

  async login(credentials: Credentials): Promise<{ user: User }> {
    const data = await request<{ user: User; token?: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
    writeToken(data.token ?? null);
    return { user: data.user };
  },

  async register(input: RegistrationInput): Promise<{ user: User }> {
    const data = await request<{ user: User; token?: string }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
    writeToken(data.token ?? null);
    return { user: data.user };
  },

  async logout(): Promise<void> {
    try {
      await request<void>("/auth/logout", { method: "POST" });
    } finally {
      writeToken(null);
    }
  },

  async switchRole(role: Role): Promise<{ user: User }> {
    const data = await request<{ user: User }>("/profile/role", {
      method: "POST",
      body: JSON.stringify({ role }),
    });
    return data;
  },

  listGigs(): Promise<{ gigs: Gig[]; total: number }> {
    return request<{ gigs: Gig[]; total: number }>("/gigs?limit=100");
  },

  suggestLocations(query: string, city: string, signal?: AbortSignal): Promise<{ suggestions: LocationSuggestion[] }> {
    const params = new URLSearchParams({ q: query });
    if (city) params.set("city", city);
    return request<{ suggestions: LocationSuggestion[] }>(`/locations/suggest?${params.toString()}`, { signal });
  },

  createGig(input: CreateGigInput): Promise<{ gig: Gig }> {
    return request<{ gig: Gig }>("/gigs", { method: "POST", body: JSON.stringify(input) });
  },

  deleteGig(id: string): Promise<void> {
    return request<void>(`/gigs/${encodeURIComponent(id)}`, { method: "DELETE" });
  },

  apply(id: string, message: string): Promise<{ gig: Gig }> {
    return request<{ gig: Gig }>(`/gigs/${encodeURIComponent(id)}/apply`, {
      method: "POST",
      body: JSON.stringify({ message }),
    });
  },

  withdraw(id: string): Promise<{ gig: Gig }> {
    return request<{ gig: Gig }>(`/gigs/${encodeURIComponent(id)}/apply`, { method: "DELETE" });
  },

  profile(): Promise<Profile> {
    return request<Profile>("/profile");
  },

  telegramStatus(): Promise<TelegramStatus> {
    return request<TelegramStatus>("/profile/telegram");
  },

  createTelegramLink(): Promise<{ url: string; expiresAt: string }> {
    return request<{ url: string; expiresAt: string }>("/profile/telegram/link", { method: "POST" });
  },

  claimPayout(gigId: string, workerId: number): Promise<{ payout: Payout }> {
    return request(`/gigs/${encodeURIComponent(gigId)}/payout`, {
      method: "POST",
      body: JSON.stringify({ workerId }),
    });
  },

  confirmPayout(gigId: string): Promise<{ payout: Payout }> {
    return request(`/gigs/${encodeURIComponent(gigId)}/payout/confirm`, { method: "POST" });
  },
};
