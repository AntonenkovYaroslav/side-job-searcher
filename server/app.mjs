import express from "express";
import { randomBytes, randomUUID } from "node:crypto";
import {
  clearSessionCookie,
  createRateLimiter,
  createSession,
  destroySession,
  hashPassword,
  publicUser,
  requireRole,
  requireUser,
  sessionCookie,
  verifyPassword,
  withAuth,
} from "./auth.mjs";
import { nowIso, transaction } from "./db.mjs";
import { WORK_CATEGORIES, notifyGigSubscribers, notifyLinkedUser } from "./telegramBot.mjs";

const DAY_MS = 24 * 60 * 60 * 1000;
const NEW_ACCOUNT_DAYS = 30;
const LOW_HISTORY_WORKERS = 3;
const GIG_LIMIT = { newAccount: 3, regular: 25 };
const PAY_TYPES = ["shift", "hour", "task"];
const FORMATS = ["offline", "remote"];
const ROLES = ["seeker", "employer"];
const CATEGORIES = WORK_CATEGORIES.map(({ value }) => value);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function sendError(response, status, code, message, details) {
  response.status(status).json({ error: details ? { code, message, details } : { code, message } });
}

function reportTelegramFailure(operation, error) {
  console.error(JSON.stringify({
    level: "error",
    service: "telegram",
    operation,
    message: error instanceof Error ? error.message : String(error),
  }));
}

function dispatchTelegram(operation, task, onSuccess) {
  void task.then((result) => onSuccess?.(result)).catch((error) => reportTelegramFailure(operation, error));
}

function asString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function checkUnknownFields(body, allowed, errors) {
  for (const key of Object.keys(body ?? {})) {
    if (!allowed.includes(key)) errors[key] = "Неизвестное поле";
  }
}

function isNewAccount(createdAt) {
  return Date.now() - new Date(createdAt).getTime() < NEW_ACCOUNT_DAYS * DAY_MS;
}

function dayOffsetOf(startsAt, now = new Date()) {
  const start = new Date(startsAt);
  const a = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((a - b) / DAY_MS);
}

function hoursBetween(start, end) {
  const toMinutes = (value) => {
    const [h, m] = value.split(":").map(Number);
    return h * 60 + m;
  };
  const diff = (toMinutes(end) - toMinutes(start) + 24 * 60) % (24 * 60);
  return Math.max(1, Math.round((diff / 60) * 10) / 10);
}

function parseList(value) {
  try {
    const parsed = JSON.parse(value ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatLocationSuggestion(placeValue, areaValue, cityValue, regionValue) {
  const place = asString(placeValue);
  const area = asString(areaValue);
  const city = asString(cityValue);
  const region = asString(regionValue);
  const label = [...new Set([place, area, city, region].filter(Boolean))].join(", ");
  return label ? { label, place: place || label, area, city } : null;
}

function photonSuggestions(data) {
  if (!isObject(data) || !Array.isArray(data.features)) return null;
  return data.features.flatMap((feature) => {
    if (!isObject(feature) || !isObject(feature.properties)) return [];
    const properties = feature.properties;
    const country = asString(properties.country).toLocaleLowerCase("ru-RU");
    const countryCode = asString(properties.countrycode).toLocaleLowerCase("ru-RU");
    if (countryCode !== "ru" && country !== "россия" && country !== "russia") return [];

    const street = asString(properties.street);
    const houseNumber = asString(properties.housenumber);
    const place =
      [street, houseNumber].filter(Boolean).join(" ") ||
      asString(properties.name) ||
      asString(properties.locality) ||
      asString(properties.district);
    const area = asString(properties.district) || asString(properties.suburb);
    const city =
      asString(properties.city) ||
      asString(properties.town) ||
      asString(properties.village) ||
      asString(properties.municipality) ||
      asString(properties.locality) ||
      asString(properties.county);
    const suggestion = formatLocationSuggestion(place, area, city, properties.state);
    return suggestion ? [suggestion] : [];
  });
}

function nominatimSuggestions(data) {
  if (!Array.isArray(data)) return null;
  return data.flatMap((result) => {
    if (!isObject(result) || !isObject(result.address)) return [];
    const address = result.address;
    if (asString(address.country_code).toLowerCase() !== "ru") return [];

    const street =
      asString(address.road) ||
      asString(address.pedestrian) ||
      asString(address.footway) ||
      asString(address.residential);
    const houseNumber = asString(address.house_number);
    const place =
      [street, houseNumber].filter(Boolean).join(" ") ||
      asString(result.name) ||
      asString(result.display_name).split(",")[0];
    const area =
      asString(address.city_district) ||
      asString(address.suburb) ||
      asString(address.neighbourhood) ||
      asString(address.county);
    const city =
      asString(address.city) ||
      asString(address.town) ||
      asString(address.village) ||
      asString(address.municipality) ||
      asString(address.county);
    const suggestion = formatLocationSuggestion(place, area, city, address.state);
    return suggestion ? [suggestion] : [];
  });
}

const GIG_SELECT = `
  SELECT g.*, u.name AS employer_name, u.city AS employer_city, u.verified AS employer_verified,
         u.created_at AS employer_created_at,
         (SELECT COUNT(DISTINCT p.worker_id) FROM payouts p
            JOIN gigs paid_gig ON paid_gig.id = p.gig_id
           WHERE p.employer_id = u.id AND p.status = 'confirmed_by_worker'
             AND datetime(p.employer_marked_paid_at) >=
                 datetime(paid_gig.starts_at, printf('+%f hours', paid_gig.hours))) AS confirmed_payouts,
         (SELECT COUNT(*) - COUNT(DISTINCT p.worker_id) FROM payouts p
            WHERE p.employer_id = u.id AND p.status = 'confirmed_by_worker') AS repeated_payouts,
         (SELECT COUNT(*) FROM payouts p
            JOIN gigs paid_gig ON paid_gig.id = p.gig_id
           WHERE p.employer_id = u.id
             AND datetime(p.employer_marked_paid_at) <
                 datetime(paid_gig.starts_at, printf('+%f hours', paid_gig.hours))) AS quick_payouts,
         (SELECT COUNT(*) FROM payouts p
           WHERE p.employer_id = u.id AND p.worker_id = u.id) AS self_payouts,
         (SELECT COUNT(*) FROM gigs closed WHERE closed.employer_id = u.id AND closed.status = 'closed') AS closed_gigs,
         (SELECT COUNT(*) FROM applications a WHERE a.gig_id = g.id AND a.status <> 'withdrawn') AS applications_count
    FROM gigs g JOIN users u ON u.id = g.employer_id`;

function publicGig(row, { user, application } = {}) {
  return {
    id: row.id,
    title: row.title,
    employer: {
      id: row.employer_id,
      name: row.employer_name,
      city: row.employer_city,
      verified: Boolean(row.employer_verified),
      confirmedPayouts: row.confirmed_payouts,
      uniqueWorkersCount: row.confirmed_payouts,
      closedGigs: row.closed_gigs,
      isNewAccount: isNewAccount(row.employer_created_at),
      repeatedPayouts: row.repeated_payouts,
      quickPayouts: row.quick_payouts,
      selfPayouts: row.self_payouts,
      reputationWarning:
        row.confirmed_payouts < LOW_HISTORY_WORKERS ||
        row.repeated_payouts > 0 ||
        row.quick_payouts > 0 ||
        row.self_payouts > 0,
      createdAt: row.employer_created_at,
    },
    pay: row.pay_amount,
    payType: row.pay_unit,
    format: row.format,
    place: row.place,
    area: row.area,
    city: row.city,
    category: row.category,
    workersNeeded: row.workers_needed ?? row.people_needed,
    peopleNeeded: row.workers_needed ?? row.people_needed,
    paymentTerms: row.payment_terms,
    transportConditions: row.transport_conditions,
    accessConditions: row.access_conditions,
    dayOffset: dayOffsetOf(row.starts_at),
    start: row.start_time,
    end: row.end_time,
    hours: row.hours,
    urgent: Boolean(row.urgent),
    noExperience: Boolean(row.no_experience),
    sameDayPay: Boolean(row.same_day_pay),
    autoCloseOnReply: Boolean(row.auto_close_on_reply),
    closed: row.status === "closed",
    tags: parseList(row.tags),
    summary: row.summary,
    description: row.description,
    requirements: parseList(row.requirements),
    schedule: row.schedule,
    contact: { name: row.contact_name, phone: row.contact_phone, note: row.contact_note },
    publishedAt: row.created_at,
    applicationsCount: row.applications_count,
    responded: Boolean(application),
    respondedAt: application?.created_at ?? null,
    isOwner: Boolean(user) && user.id === row.employer_id,
    myApplication: application
      ? {
          id: application.id,
          status: application.status,
          message: application.message,
          createdAt: application.created_at,
        }
      : null,
  };
}

function applicationFor(db, gigId, userId) {
  if (!userId) return null;
  return (
    db
      .prepare(
        `SELECT id, gig_id, message, status, created_at FROM applications
          WHERE gig_id = ? AND worker_id = ? AND status <> 'withdrawn'`,
      )
      .get(gigId, userId) ?? null
  );
}

function validateRegistration(body) {
  const errors = {};
  checkUnknownFields(body, ["name", "login", "password", "role", "city"], errors);
  const name = asString(body?.name);
  const login = asString(body?.login).toLowerCase();
  const password = typeof body?.password === "string" ? body.password : "";
  const role = asString(body?.role) || "seeker";
  const city = asString(body?.city) || "Москва";

  if (name.length < 2 || name.length > 60) errors.name = "Имя от 2 до 60 символов";
  if (!/^[^\s]{3,80}$/.test(login)) errors.login = "Логин от 3 до 80 символов без пробелов";
  if (password.length < 6 || password.length > 72) errors.password = "Пароль от 6 до 72 символов";
  if (!ROLES.includes(role)) errors.role = "Роль: seeker или employer";
  if (city.length > 60) errors.city = "Город слишком длинный";

  if (Object.keys(errors).length > 0) return { errors };
  return { value: { name, login, password, role, city } };
}

function validateGigInput(body) {
  const errors = {};
  checkUnknownFields(
    body,
    [
      "title",
      "pay",
      "payType",
      "format",
      "place",
      "area",
      "city",
      "category",
      "workersNeeded",
      "peopleNeeded",
      "paymentTerms",
      "transportConditions",
      "accessConditions",
      "date",
      "dayOffset",
      "start",
      "end",
      "schedule",
      "summary",
      "description",
      "requirements",
      "tags",
      "urgent",
      "noExperience",
      "sameDayPay",
      "autoCloseOnReply",
      "contactName",
      "contactPhone",
      "contactNote",
    ],
    errors,
  );

  const title = asString(body?.title);
  const pay = Number(body?.pay);
  const payType = asString(body?.payType);
  const format = asString(body?.format) || "offline";
  const city = asString(body?.city) || "Москва";
  const category = asString(body?.category) || "other";
  let dayOffset = Number(body?.dayOffset ?? 0);
  let selectedDate = null;
  if (body?.date !== undefined) {
    const dateValue = asString(body.date);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue);
    if (!match) {
      errors.date = "Дата должна быть в формате ГГГГ-ММ-ДД";
    } else {
      const [, yearText, monthText, dayText] = match;
      const year = Number(yearText);
      const month = Number(monthText);
      const day = Number(dayText);
      const date = new Date(year, month - 1, day);
      if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
        errors.date = "Укажите существующую дату";
      } else {
        selectedDate = date;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        dayOffset = Math.round(
          (Date.UTC(year, month - 1, day) -
            Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) /
            DAY_MS,
        );
      }
    }
  }
  const start = asString(body?.start);
  const end = asString(body?.end);
  const place = asString(body?.place);
  const area = asString(body?.area);
  const workersNeeded = Number(body?.workersNeeded ?? body?.peopleNeeded ?? 1);
  const paymentTerms = asString(body?.paymentTerms);
  const transportConditions = asString(body?.transportConditions);
  const accessConditions = asString(body?.accessConditions);
  const schedule = asString(body?.schedule);
  const summary = asString(body?.summary);
  const description = asString(body?.description);
  const requirements = Array.isArray(body?.requirements) ? body.requirements : [];
  const tags = Array.isArray(body?.tags) ? body.tags : [];

  if (title.length < 5 || title.length > 120) errors.title = "Название от 5 до 120 символов";
  if (!Number.isInteger(pay) || pay < 100 || pay > 500000) errors.pay = "Сумма от 100 до 500 000 ₽";
  if (!PAY_TYPES.includes(payType)) errors.payType = "Оплата: shift, hour или task";
  if (!FORMATS.includes(format)) errors.format = "Формат: offline или remote";
  if (format === "offline" && (place.length < 2 || place.length > 80)) {
    errors.place = "Укажите район";
  }
  if (city.length > 60) errors.city = "Город слишком длинный";
  if (!CATEGORIES.includes(category)) errors.category = "Выберите тип работ";
  if (area.length > 120) errors.area = "Район или направление — до 120 символов";
  if (!Number.isInteger(workersNeeded) || workersNeeded < 1 || workersNeeded > 100) {
    errors.workersNeeded = "Количество людей от 1 до 100";
  }
  for (const [field, value] of [
    ["paymentTerms", paymentTerms],
    ["transportConditions", transportConditions],
    ["accessConditions", accessConditions],
  ]) {
    if (value.length > 300) errors[field] = "Условия — до 300 символов";
  }
  if (!Number.isInteger(dayOffset) || dayOffset < 0 || dayOffset > 30) {
    errors[body?.date === undefined ? "dayOffset" : "date"] = "Дата: от сегодня до 30 дней вперёд";
  }
  if (!TIME.test(start)) errors.start = "Время начала в формате 18:00";
  if (!TIME.test(end)) errors.end = "Время окончания в формате 23:00";
  if (schedule.length < 5 || schedule.length > 300) errors.schedule = "График от 5 до 300 символов";
  if (summary.length < 5 || summary.length > 300) errors.summary = "Краткое описание от 5 до 300 символов";
  if (description.length < 40 || description.length > 3000) {
    errors.description = "Описание от 40 до 3000 символов";
  }
  if (requirements.length > 10 || requirements.some((item) => typeof item !== "string" || item.length > 200)) {
    errors.requirements = "До 10 требований, каждое до 200 символов";
  }
  if (tags.length > 6 || tags.some((item) => typeof item !== "string" || !item.trim() || item.length > 40)) {
    errors.tags = "До 6 тегов, каждый до 40 символов";
  }
  for (const field of ["urgent", "noExperience", "sameDayPay", "autoCloseOnReply"]) {
    if (body?.[field] !== undefined && typeof body[field] !== "boolean") {
      errors[field] = "Ожидается true или false";
    }
  }
  for (const field of ["contactName", "contactPhone", "contactNote"]) {
    if (body?.[field] !== undefined && typeof body[field] !== "string") {
      errors[field] = "Ожидается строка";
    }
  }

  if (Object.keys(errors).length > 0) return { errors };

  const startsAt = selectedDate ?? new Date();
  startsAt.setHours(0, 0, 0, 0);
  if (!selectedDate) startsAt.setDate(startsAt.getDate() + dayOffset);
  const [hours, minutes] = start.split(":").map(Number);
  startsAt.setHours(hours, minutes, 0, 0);

  return {
    value: {
      title,
      pay,
      payType,
      format,
      place: format === "remote" ? "Удалённо" : place,
      area,
      city,
      category,
      workersNeeded,
      paymentTerms,
      transportConditions,
      accessConditions,
      dayOffset,
      start,
      end,
      startsAt: startsAt.toISOString(),
      hours: hoursBetween(start, end),
      schedule,
      summary: summary || description.slice(0, 140),
      description,
      requirements: requirements.map((item) => item.trim()).filter(Boolean),
      tags: tags.map((item) => item.trim()).filter(Boolean),
      urgent: Boolean(body?.urgent),
      noExperience: Boolean(body?.noExperience),
      sameDayPay: Boolean(body?.sameDayPay),
      autoCloseOnReply: Boolean(body?.autoCloseOnReply),
      contactName: asString(body?.contactName),
      contactPhone: asString(body?.contactPhone),
      contactNote: asString(body?.contactNote),
    },
  };
}

export function ownGigsWithApplications(db, user) {
  const gigRows = db
    .prepare(`${GIG_SELECT} WHERE g.employer_id = ? ORDER BY g.starts_at ASC`)
    .all(user.id);
  const applicationRows = db
    .prepare(
      `SELECT a.id, a.gig_id, a.message, a.status, a.created_at,
              w.id AS worker_id, w.name AS worker_name, w.login AS worker_login,
              w.city AS worker_city, w.verified AS worker_verified, w.created_at AS worker_created_at,
              p.id AS payout_id, p.amount AS payout_amount, p.status AS payout_status,
              p.employer_marked_paid_at AS payout_claimed_at,
              p.worker_confirmed_at AS payout_confirmed_at,
              CASE WHEN p.id IS NOT NULL AND datetime(p.employer_marked_paid_at) <
                datetime(g.starts_at, printf('+%f hours', g.hours)) THEN 1 ELSE 0 END AS payout_too_fast
         FROM applications a
         JOIN users w ON w.id = a.worker_id
         JOIN gigs g ON g.id = a.gig_id
         LEFT JOIN payouts p ON p.gig_id = a.gig_id AND p.worker_id = a.worker_id
        WHERE g.employer_id = ? AND a.status <> 'withdrawn'
        ORDER BY a.created_at DESC`,
    )
    .all(user.id);

  return gigRows.map((row) => ({
    ...publicGig(row, { user }),
    applications: applicationRows
      .filter((application) => application.gig_id === row.id)
      .map((application) => ({
        id: application.id,
        message: application.message,
        status: application.status,
        createdAt: application.created_at,
        worker: {
          id: application.worker_id,
          name: application.worker_name,
          login: application.worker_login,
          city: application.worker_city,
          verified: Boolean(application.worker_verified),
          createdAt: application.worker_created_at,
        },
        payout: application.payout_id
          ? {
              id: application.payout_id,
              amount: application.payout_amount,
              status: application.payout_status,
              claimedAt: application.payout_claimed_at,
              confirmedAt: application.payout_confirmed_at,
              tooFast: Boolean(application.payout_too_fast),
            }
          : null,
      })),
  }));
}

export function createApp(db) {
  const app = express();
  app.disable("x-powered-by");
  // Ответы API зависят от пользователя и меняются на каждом отклике. С ETag браузер
  // или прокси превью отвечает 304 без тела, fetch считает такой ответ неуспешным,
  // и лента падала в «Не удалось выполнить запрос» с нулём подработок.
  app.disable("etag");
  app.set("trust proxy", true);
  app.use("/api", (_request, response, next) => {
    response.set("Cache-Control", "no-store, max-age=0");
    next();
  });
  app.use(express.json({ limit: "256kb" }));
  app.use(withAuth(db));

  app.use((request, response, next) => {
    request.requestId = randomUUID();
    const started = Date.now();
    response.set("X-Request-Id", request.requestId);
    response.on("finish", () => {
      console.log(
        JSON.stringify({
          level: "info",
          requestId: request.requestId,
          method: request.method,
          path: request.originalUrl,
          status: response.statusCode,
          durationMs: Date.now() - started,
          userId: request.user?.id ?? null,
        }),
      );
    });
    next();
  });

  const authLimiter = createRateLimiter({ windowMs: 5 * 60_000, max: 40 });

  app.get("/healthz", (_request, response) => {
    const check = db.prepare("SELECT 1 AS ok").get();
    response.json({ status: check?.ok === 1 ? "ok" : "error" });
  });

  // --- Аккаунты и сессия ---
  app.post("/api/auth/register", authLimiter, (request, response) => {
    if (!isObject(request.body)) {
      sendError(response, 400, "validation_error", "Ожидается JSON-объект");
      return;
    }
    const { errors, value } = validateRegistration(request.body);
    if (errors) {
      sendError(response, 400, "validation_error", "Проверьте поля формы", errors);
      return;
    }
    if (db.prepare("SELECT id FROM users WHERE login = ?").get(value.login)) {
      sendError(response, 409, "login_taken", "Этот логин уже занят");
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO users (name, login, password_hash, role, city, created_at, verified)
         VALUES (?, ?, ?, ?, ?, ?, 0)`,
      )
      .run(value.name, value.login, hashPassword(value.password), value.role, value.city, nowIso());
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(info.lastInsertRowid));
    const token = createSession(db, user.id);
    response.set("Set-Cookie", sessionCookie(token));
    response.status(201).json({ user: publicUser(user), token });
  });

  app.post("/api/auth/login", authLimiter, (request, response) => {
    if (!isObject(request.body)) {
      sendError(response, 400, "validation_error", "Ожидается JSON-объект");
      return;
    }
    const errors = {};
    checkUnknownFields(request.body, ["login", "password"], errors);
    const login = asString(request.body.login).toLowerCase();
    const password = typeof request.body.password === "string" ? request.body.password : "";
    if (!login) errors.login = "Укажите логин";
    if (!password) errors.password = "Укажите пароль";
    if (Object.keys(errors).length > 0) {
      sendError(response, 400, "validation_error", "Проверьте поля формы", errors);
      return;
    }
    const user = db.prepare("SELECT * FROM users WHERE login = ?").get(login);
    if (!user || !verifyPassword(password, user.password_hash)) {
      sendError(response, 401, "invalid_credentials", "Неверный логин или пароль");
      return;
    }
    const token = createSession(db, user.id);
    response.set("Set-Cookie", sessionCookie(token));
    response.json({ user: publicUser(user), token });
  });

  app.post("/api/auth/logout", (request, response) => {
    destroySession(db, request.sessionToken);
    response.set("Set-Cookie", clearSessionCookie());
    response.status(204).end();
  });

  app.get("/api/auth/session", (request, response) => {
    response.json({ user: request.user ? publicUser(request.user) : null });
  });

  app.get("/api/auth/me", (request, response) => {
    if (!request.user) {
      sendError(response, 401, "unauthorized", "Нужно войти в аккаунт");
      return;
    }
    response.json({ user: publicUser(request.user) });
  });

  app.get("/api/locations/suggest", async (request, response) => {
    const query = asString(request.query.q);
    const city = asString(request.query.city);
    if (query.length < 3 || query.length > 120 || city.length > 60) {
      sendError(response, 400, "validation_error", "Укажите запрос от 3 до 120 символов", {
        q: "Запрос от 3 до 120 символов",
      });
      return;
    }

    const cleanQuery = query
      .replace(/\s+/g, " ")
      .replace(/^[,\s]+|[,\s]+$/g, "")
      .replace(/(?:,\s*)?(?:Россия|Russia)$/i, "")
      .trim();
    const normalizedCity = city.replace(/\s+/g, " ").trim();
    const queryIncludesCity =
      normalizedCity &&
      cleanQuery.toLocaleLowerCase("ru-RU").includes(normalizedCity.toLocaleLowerCase("ru-RU"));
    const searchQuery = [cleanQuery, normalizedCity && !queryIncludesCity ? normalizedCity : "", "Россия"]
      .filter(Boolean)
      .join(", ");
    const url = new URL("https://photon.komoot.io/api/");
    url.searchParams.set("q", searchQuery);
    url.searchParams.set("lang", "ru");
    url.searchParams.set("limit", "6");
    url.searchParams.set("bbox", "19.63,41.18,180,81.86");

    let photonFailure = null;
    try {
      const geocoderResponse = await fetch(url, {
        headers: {
          "User-Agent": "SmenaJobSearch/1.0 (+https://github.com/AntonenkovYaroslav/side-job-searcher)",
          "Accept-Language": "ru",
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!geocoderResponse.ok) {
        const responseBody = await geocoderResponse.text();
        photonFailure = `HTTP ${geocoderResponse.status}`;
        if (geocoderResponse.status === 400) {
          console.warn(JSON.stringify({
            level: "warn",
            service: "photon",
            status: geocoderResponse.status,
            parameters: Object.fromEntries(url.searchParams.entries()),
            response: responseBody.slice(0, 500),
          }));
        } else {
          console.warn(JSON.stringify({
            level: "warn",
            service: "photon",
            status: geocoderResponse.status,
            message: responseBody.slice(0, 300),
          }));
        }
      } else {
        const data = await geocoderResponse.json();
        const suggestions = photonSuggestions(data);
        if (suggestions === null) {
          photonFailure = "invalid_response";
        } else if (suggestions.length > 0) {
          response.json({ suggestions: suggestions.slice(0, 6) });
          return;
        } else {
          photonFailure = "no_results";
        }
      }
    } catch (error) {
      photonFailure = error instanceof Error ? error.message : String(error);
    }

    console.warn(JSON.stringify({
      level: "warn",
      service: "geocoder",
      provider: "photon",
      fallback: "nominatim",
      query: searchQuery,
      reason: photonFailure,
    }));

    const fallbackUrl = new URL("https://nominatim.openstreetmap.org/search");
    fallbackUrl.searchParams.set("q", searchQuery);
    fallbackUrl.searchParams.set("format", "jsonv2");
    fallbackUrl.searchParams.set("addressdetails", "1");
    fallbackUrl.searchParams.set("limit", "6");
    fallbackUrl.searchParams.set("countrycodes", "ru");
    fallbackUrl.searchParams.set("accept-language", "ru");

    try {
      const fallbackResponse = await fetch(fallbackUrl, {
        headers: {
          "User-Agent": "SmenaJobSearch/1.0 (+https://github.com/AntonenkovYaroslav/side-job-searcher)",
          "Accept-Language": "ru",
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!fallbackResponse.ok) {
        const responseBody = await fallbackResponse.text();
        console.error(JSON.stringify({
          level: "error",
          service: "nominatim",
          status: fallbackResponse.status,
          query: searchQuery,
          response: responseBody.slice(0, 300),
        }));
        sendError(response, 502, "geocoder_unavailable", "Сервисы подсказок адресов временно недоступны");
        return;
      }

      const data = await fallbackResponse.json();
      const suggestions = nominatimSuggestions(data);
      if (suggestions === null) {
        console.error(JSON.stringify({
          level: "error",
          service: "nominatim",
          message: "invalid_response",
          query: searchQuery,
        }));
        sendError(response, 502, "geocoder_invalid_response", "Сервис адресов вернул некорректный ответ");
        return;
      }
      response.json({ suggestions: suggestions.slice(0, 6) });
    } catch (error) {
      console.error(JSON.stringify({
        level: "error",
        service: "nominatim",
        query: searchQuery,
        message: error instanceof Error ? error.message : String(error),
      }));
      sendError(response, 502, "geocoder_unavailable", "Не удалось получить подсказки адресов");
    }
  });

  // --- Подработки ---
  app.get("/api/gigs", (request, response) => {
    const limit = Math.min(Math.max(Number(request.query.limit) || 50, 1), 100);
    const offset = Math.max(Number(request.query.offset) || 0, 0);
    const rows = db
      .prepare(`${GIG_SELECT} ORDER BY g.starts_at ASC, g.created_at DESC LIMIT ? OFFSET ?`)
      .all(limit, offset);
    const total = db.prepare("SELECT COUNT(*) AS count FROM gigs").get().count;

    response.json({
      gigs: rows.map((row) =>
        publicGig(row, { user: request.user, application: applicationFor(db, row.id, request.user?.id) }),
      ),
      total,
      limit,
      offset,
    });
  });

  app.get("/api/gigs/:id", (request, response) => {
    const row = db.prepare(`${GIG_SELECT} WHERE g.id = ?`).get(request.params.id);
    if (!row) {
      sendError(response, 404, "not_found", "Подработка не найдена");
      return;
    }
    response.json({
      gig: publicGig(row, {
        user: request.user,
        application: applicationFor(db, row.id, request.user?.id),
      }),
    });
  });

  app.post("/api/gigs", requireUser, (request, response) => {
    if (!isObject(request.body)) {
      sendError(response, 400, "validation_error", "Ожидается JSON-объект");
      return;
    }
    const { errors, value } = validateGigInput(request.body);
    if (errors) {
      sendError(response, 400, "validation_error", "Проверьте поля формы", errors);
      return;
    }

    const active = db
      .prepare("SELECT COUNT(*) AS count FROM gigs WHERE employer_id = ? AND status = 'open'")
      .get(request.user.id).count;
    const limit = isNewAccount(request.user.created_at) ? GIG_LIMIT.newAccount : GIG_LIMIT.regular;
    if (active >= limit) {
      sendError(
        response,
        429,
        "gig_limit_reached",
        `Лимит активных объявлений для нового аккаунта — ${limit}. Закройте или удалите старое.`,
        { limit, active },
      );
      return;
    }

    const id = `gig-${randomUUID()}`;
    db.prepare(
      `INSERT INTO gigs (id, employer_id, title, pay_amount, pay_unit, format, place, city,
         starts_at, start_time, end_time, hours, schedule, summary, description, requirements, tags,
         urgent, no_experience, same_day_pay, auto_close_on_reply, status,
         contact_name, contact_phone, contact_note, created_at, area, people_needed,
         payment_terms, transport_conditions, access_conditions, category, workers_needed)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      request.user.id,
      value.title,
      value.pay,
      value.payType,
      value.format,
      value.place,
      value.city,
      value.startsAt,
      value.start,
      value.end,
      value.hours,
      value.schedule,
      value.summary,
      value.description,
      JSON.stringify(value.requirements),
      JSON.stringify(value.tags),
      value.urgent ? 1 : 0,
      value.noExperience ? 1 : 0,
      value.sameDayPay ? 1 : 0,
      value.autoCloseOnReply ? 1 : 0,
      value.contactName || request.user.name,
      value.contactPhone,
      value.contactNote,
      nowIso(),
      value.area,
      value.workersNeeded,
      value.paymentTerms,
      value.transportConditions,
      value.accessConditions,
      value.category,
      value.workersNeeded,
    );

    const row = db.prepare(`${GIG_SELECT} WHERE g.id = ?`).get(id);
    dispatchTelegram("gig_subscriptions", notifyGigSubscribers(db, row), (result) => {
      console.log(JSON.stringify({
        level: "info",
        service: "telegram",
        message: "gig subscription push",
        gigId: id,
        matchedSubscribers: result.matchedCount,
        sentSubscribers: result.sentCount,
        pushSent: result.pushSent,
        skippedReason: result.skippedReason,
        failedSubscribers: result.failedCount,
        errors: result.errors,
      }));
    });
    response.status(201).json({ gig: publicGig(row, { user: request.user }) });
  });

  app.delete("/api/gigs/:id", requireUser, (request, response) => {
    const gig = db.prepare("SELECT id, employer_id FROM gigs WHERE id = ?").get(request.params.id);
    if (!gig) {
      sendError(response, 404, "not_found", "Подработка не найдена");
      return;
    }
    if (gig.employer_id !== request.user.id) {
      sendError(response, 403, "forbidden", "Удалить объявление может только его автор");
      return;
    }
    db.prepare("DELETE FROM gigs WHERE id = ?").run(gig.id);
    response.status(204).end();
  });

  // --- Отклики ---
  app.post("/api/gigs/:id/apply", requireRole("seeker"), (request, response) => {
    const gig = db.prepare("SELECT * FROM gigs WHERE id = ?").get(request.params.id);
    if (!gig) {
      sendError(response, 404, "not_found", "Подработка не найдена");
      return;
    }
    if (gig.employer_id === request.user.id) {
      sendError(response, 403, "own_gig", "Нельзя откликнуться на своё объявление");
      return;
    }
    if (gig.status === "closed") {
      sendError(response, 409, "gig_closed", "Набор на эту подработку закрыт");
      return;
    }
    if (applicationFor(db, gig.id, request.user.id)) {
      sendError(response, 409, "already_applied", "Вы уже откликнулись на эту подработку");
      return;
    }
    if (request.body?.message !== undefined && typeof request.body.message !== "string") {
      sendError(response, 400, "validation_error", "Сообщение должно быть строкой", {
        message: "Сообщение должно быть строкой",
      });
      return;
    }
    const message = asString(request.body?.message).slice(0, 500);

    const result = transaction(db, () => {
      db.prepare(
        `INSERT INTO applications (gig_id, worker_id, message, status, created_at)
         VALUES (?, ?, ?, 'sent', ?)
         ON CONFLICT(gig_id, worker_id) DO UPDATE SET
           message = excluded.message, status = 'sent', created_at = excluded.created_at`,
      ).run(gig.id, request.user.id, message, nowIso());
      if (gig.auto_close_on_reply) {
        db.prepare("UPDATE gigs SET status = 'closed' WHERE id = ?").run(gig.id);
      }
      const application = applicationFor(db, gig.id, request.user.id);
      const row = db.prepare(`${GIG_SELECT} WHERE g.id = ?`).get(gig.id);
      return { application, gig: publicGig(row, { user: request.user, application }) };
    });

    dispatchTelegram(
      "new_application",
      notifyLinkedUser(
        db,
        gig.employer_id,
        `Новый отклик на «${gig.title}» от ${request.user.name}${message ? `: ${message}` : ""}`,
      ),
    );
    response.status(201).json(result);
  });

  app.delete("/api/gigs/:id/apply", requireRole("seeker"), (request, response) => {
    const gig = db.prepare("SELECT * FROM gigs WHERE id = ?").get(request.params.id);
    if (!gig) {
      sendError(response, 404, "not_found", "Подработка не найдена");
      return;
    }
    const application = applicationFor(db, gig.id, request.user.id);
    if (!application) {
      sendError(response, 404, "not_found", "Отклик не найден");
      return;
    }

    const row = transaction(db, () => {
      db.prepare("UPDATE applications SET status = 'withdrawn' WHERE id = ?").run(application.id);
      if (gig.auto_close_on_reply && gig.status === "closed") {
        const remaining = db
          .prepare("SELECT COUNT(*) AS count FROM applications WHERE gig_id = ? AND status <> 'withdrawn'")
          .get(gig.id).count;
        if (remaining === 0) {
          db.prepare("UPDATE gigs SET status = 'open' WHERE id = ?").run(gig.id);
        }
      }
      return db.prepare(`${GIG_SELECT} WHERE g.id = ?`).get(gig.id);
    });

    response.json({ gig: publicGig(row, { user: request.user }) });
  });

  app.post("/api/gigs/:id/payout", requireRole("employer"), (request, response) => {
    if (!isObject(request.body)) {
      sendError(response, 400, "validation_error", "Ожидается JSON-объект");
      return;
    }
    const errors = {};
    checkUnknownFields(request.body, ["workerId"], errors);
    const workerId = Number(request.body.workerId);
    if (!Number.isInteger(workerId) || workerId < 1) errors.workerId = "Укажите исполнителя";
    if (Object.keys(errors).length > 0) {
      sendError(response, 400, "validation_error", "Проверьте поля запроса", errors);
      return;
    }

    const gig = db
      .prepare("SELECT id, employer_id, pay_amount, title FROM gigs WHERE id = ?")
      .get(request.params.id);
    if (!gig) {
      sendError(response, 404, "not_found", "Подработка не найдена");
      return;
    }
    if (gig.employer_id !== request.user.id) {
      sendError(response, 403, "forbidden", "Отметить выплату может только автор подработки");
      return;
    }
    if (workerId === gig.employer_id) {
      sendError(response, 400, "self_payout", "Нельзя отметить выплату самому себе");
      return;
    }
    const application = db
      .prepare("SELECT id FROM applications WHERE gig_id = ? AND worker_id = ? AND status <> 'withdrawn'")
      .get(gig.id, workerId);
    if (!application) {
      sendError(response, 404, "application_not_found", "Активный отклик исполнителя не найден");
      return;
    }
    if (db.prepare("SELECT id FROM payouts WHERE gig_id = ? AND worker_id = ?").get(gig.id, workerId)) {
      sendError(response, 409, "payout_already_claimed", "Выплата по этой подработке уже отмечена");
      return;
    }

    const claimedAt = nowIso();
    const payoutId = transaction(db, () => {
      const result = db
        .prepare(
          `INSERT INTO payouts (gig_id, employer_id, worker_id, amount, employer_marked_paid_at, status)
           VALUES (?, ?, ?, ?, ?, 'claimed_by_employer')`,
        )
        .run(gig.id, gig.employer_id, workerId, gig.pay_amount, claimedAt);
      return Number(result.lastInsertRowid);
    });
    dispatchTelegram(
      "payout_claimed",
      notifyLinkedUser(
        db,
        workerId,
        `Работодатель отметил смену «${gig.title}» выполненной и оплаченной. Подтвердите получение в профиле на сайте.`,
      ),
    );
    response.status(201).json({
      payout: {
        id: payoutId,
        amount: gig.pay_amount,
        status: "claimed_by_employer",
        claimedAt,
        confirmedAt: null,
      },
    });
  });

  app.post("/api/gigs/:id/payout/confirm", requireRole("seeker"), (request, response) => {
    const payout = db
      .prepare(
        `SELECT p.id, p.amount, p.status, p.employer_marked_paid_at, p.worker_confirmed_at,
                g.starts_at, g.hours
           FROM payouts p JOIN gigs g ON g.id = p.gig_id
          WHERE p.gig_id = ? AND p.worker_id = ?`,
      )
      .get(request.params.id, request.user.id);
    if (!payout) {
      sendError(response, 404, "not_found", "Отмеченная выплата не найдена");
      return;
    }
    if (payout.status === "confirmed_by_worker") {
      sendError(response, 409, "payout_already_confirmed", "Получение выплаты уже подтверждено");
      return;
    }

    const confirmedAt = nowIso();
    db.prepare(
      `UPDATE payouts
          SET status = 'confirmed_by_worker', worker_confirmed_at = ?
        WHERE id = ? AND worker_id = ? AND status = 'claimed_by_employer'`,
    ).run(confirmedAt, payout.id, request.user.id);
    response.json({
      payout: {
        id: payout.id,
        amount: payout.amount,
        status: "confirmed_by_worker",
        claimedAt: payout.employer_marked_paid_at,
        confirmedAt,
        tooFast:
          new Date(payout.employer_marked_paid_at).getTime() <
          new Date(payout.starts_at).getTime() + payout.hours * 60 * 60 * 1000,
      },
    });
  });

  // --- Профиль ---
  app.post("/api/profile/role", requireUser, (request, response) => {
    const role = request.body?.role;
    if (role !== "seeker" && role !== "employer") {
      sendError(response, 400, "validation_error", "Неизвестная роль", { role: "Выберите роль" });
      return;
    }
    db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, request.user.id);
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(request.user.id);
    response.json({ user: publicUser(row) });
  });

  app.get("/api/profile/telegram", requireUser, (request, response) => {
    const subscription = db
      .prepare(
        `SELECT chat_id, username, is_active, city, category, min_pay, updated_at
           FROM telegram_subscriptions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1`,
      )
      .get(request.user.id);
    response.json({
      linked: Boolean(subscription),
      username: subscription?.username ?? "",
      isActive: Boolean(subscription?.is_active),
      city: subscription?.city ?? "",
      category: subscription?.category ?? "",
      minPay: subscription?.min_pay ?? 0,
    });
  });

  app.post("/api/profile/telegram/link", requireUser, (request, response) => {
    const botUsername = asString(process.env.TELEGRAM_BOT_USERNAME).replace(/^@/, "");
    if (!process.env.TELEGRAM_BOT_TOKEN || !botUsername) {
      sendError(response, 503, "telegram_not_configured", "Привязка Telegram пока не настроена на сервере");
      return;
    }
    const code = randomBytes(16).toString("base64url");
    const createdAt = nowIso();
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
    transaction(db, () => {
      db.prepare("DELETE FROM telegram_link_codes WHERE user_id = ? AND used_at IS NULL").run(request.user.id);
      db.prepare(
        "INSERT INTO telegram_link_codes (code, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
      ).run(code, request.user.id, createdAt, expiresAt);
    });
    response.status(201).json({
      url: `https://t.me/${botUsername}?start=${code}`,
      expiresAt,
    });
  });

  app.get("/api/profile", requireUser, (request, response) => {
    const user = request.user;

    if (user.role === "seeker") {
      const rows = db
        .prepare(
          `SELECT a.id AS application_id, a.status AS application_status, a.message,
                  a.created_at AS applied_at,
                  g.id, g.title, g.pay_amount, g.pay_unit, g.format, g.place, g.city, g.starts_at,
                  g.area, g.category, g.people_needed, g.workers_needed,
                  g.payment_terms, g.transport_conditions, g.access_conditions,
                  g.start_time, g.end_time, g.hours, g.status, g.auto_close_on_reply,
                  e.name AS employer_name,
                  p.id AS payout_id, p.amount AS payout_amount, p.status AS payout_status,
                  p.employer_marked_paid_at AS payout_claimed_at,
                  p.worker_confirmed_at AS payout_confirmed_at,
                  CASE WHEN p.id IS NOT NULL AND datetime(p.employer_marked_paid_at) <
                    datetime(g.starts_at, printf('+%f hours', g.hours)) THEN 1 ELSE 0 END AS payout_too_fast
             FROM applications a
             JOIN gigs g ON g.id = a.gig_id
             JOIN users e ON e.id = g.employer_id
             LEFT JOIN payouts p ON p.gig_id = g.id AND p.worker_id = a.worker_id
            WHERE a.worker_id = ? AND a.status <> 'withdrawn'
            ORDER BY a.created_at DESC`,
        )
        .all(user.id);

      const confirmed = rows.filter((row) => row.payout_status === "confirmed_by_worker");
      response.json({
        user: publicUser(user),
        stats: {
          responses: rows.length,
          confirmedPayouts: confirmed.length,
          earned: confirmed.reduce((sum, row) => sum + row.payout_amount, 0),
        },
        applications: rows.map((row) => ({
          id: row.application_id,
          status: row.application_status,
          message: row.message,
          createdAt: row.applied_at,
          payout: row.payout_id
            ? {
                id: row.payout_id,
                amount: row.payout_amount,
                status: row.payout_status,
                claimedAt: row.payout_claimed_at,
                confirmedAt: row.payout_confirmed_at,
                tooFast: Boolean(row.payout_too_fast),
              }
            : null,
          gig: {
            id: row.id,
            title: row.title,
            employer: row.employer_name,
            pay: row.pay_amount,
            payType: row.pay_unit,
            format: row.format,
            place: row.place,
            area: row.area,
            city: row.city,
            category: row.category,
            workersNeeded: row.workers_needed ?? row.people_needed,
            peopleNeeded: row.workers_needed ?? row.people_needed,
            paymentTerms: row.payment_terms,
            transportConditions: row.transport_conditions,
            accessConditions: row.access_conditions,
            dayOffset: dayOffsetOf(row.starts_at),
            start: row.start_time,
            end: row.end_time,
            hours: row.hours,
            autoCloseOnReply: Boolean(row.auto_close_on_reply),
            closed: row.status === "closed",
          },
        })),
        gigs: ownGigsWithApplications(db, user),
      });
      return;
    }

    const gigs = ownGigsWithApplications(db, user);
    const gigRows = db
      .prepare(`${GIG_SELECT} WHERE g.employer_id = ? ORDER BY g.starts_at ASC`)
      .all(user.id);

    response.json({
      user: publicUser(user),
      stats: {
        openGigs: gigRows.filter((row) => row.status === "open").length,
        closedGigs: gigRows.filter((row) => row.status === "closed").length,
        confirmedPayouts: gigRows[0]?.confirmed_payouts ?? 0,
        applications: gigs.reduce((sum, gig) => sum + gig.applications.length, 0),
      },
      gigs,
    });
  });

  app.use("/api", (_request, response) => {
    sendError(response, 404, "not_found", "Такого метода API нет");
  });

  app.use((error, request, response, _next) => {
    if (error?.type === "entity.parse.failed") {
      sendError(response, 400, "invalid_json", "Тело запроса — некорректный JSON");
      return;
    }
    if (error?.type === "entity.too.large") {
      sendError(response, 413, "payload_too_large", "Тело запроса слишком большое");
      return;
    }
    console.error(
      JSON.stringify({
        level: "error",
        requestId: request.requestId,
        path: request.originalUrl,
        message: error?.message,
        stack: error?.stack,
      }),
    );
    sendError(response, 500, "internal_error", "Внутренняя ошибка сервера");
  });

  return app;
}
