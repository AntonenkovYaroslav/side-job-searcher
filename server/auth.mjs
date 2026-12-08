import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { nowIso } from "./db.mjs";

const SESSION_COOKIE = "sid";
const KEY_LENGTH = 64;

export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, KEY_LENGTH).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored ?? "").split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function createSession(db, userId) {
  const token = randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)").run(
    token,
    userId,
    nowIso(),
  );
  return token;
}

export function destroySession(db, token) {
  if (token) db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
}

export function readSessionToken(request) {
  const header = request.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice(7).trim();
  const raw = request.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function sessionCookie(token) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000`;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`;
}

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    login: row.login,
    role: row.role,
    city: row.city,
    verified: Boolean(row.verified),
    createdAt: row.created_at,
  };
}

/** Прикрепляет request.user (или null) и отдаёт хелперы для защищённых маршрутов. */
export function withAuth(db) {
  const findUser = db.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
  );
  return (request, _response, next) => {
    const token = readSessionToken(request);
    request.sessionToken = token;
    request.user = token ? (findUser.get(token) ?? null) : null;
    next();
  };
}

export function requireUser(request, response, next) {
  if (!request.user) {
    response.status(401).json({ error: { code: "unauthorized", message: "Нужно войти в аккаунт." } });
    return;
  }
  next();
}

export function requireRole(role) {
  return (request, response, next) => {
    if (!request.user) {
      response.status(401).json({ error: { code: "unauthorized", message: "Нужно войти в аккаунт." } });
      return;
    }
    if (request.user.role !== role) {
      response.status(403).json({
        error: { code: "forbidden", message: "Действие доступно только для другой роли." },
      });
      return;
    }
    next();
  };
}

/** Простой ограничитель попыток входа: N запросов на адрес за окно. */
export function createRateLimiter({ windowMs = 5 * 60_000, max = 30 } = {}) {
  const hits = new Map();
  return (request, response, next) => {
    const key = request.ip ?? "unknown";
    const now = Date.now();
    const bucket = hits.get(key) ?? { count: 0, resetAt: now + windowMs };
    if (now > bucket.resetAt) {
      bucket.count = 0;
      bucket.resetAt = now + windowMs;
    }
    bucket.count += 1;
    hits.set(key, bucket);
    if (bucket.count > max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      response.set("Retry-After", String(retryAfter));
      response.status(429).json({
        error: {
          code: "rate_limited",
          message: "Слишком много попыток. Попробуйте через несколько минут.",
          details: { retryAfter },
        },
      });
      return;
    }
    next();
  };
}
