import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../app.mjs";
import { openDatabase } from "../db.mjs";
import { seedDemoData } from "../seed.mjs";
import {
  matchGigToSubscription,
  notifyGigSubscribers,
  processTelegramUpdate,
  startTelegramBot,
} from "../telegramBot.mjs";

async function startServer({ seed = true } = {}) {
  const db = openDatabase(":memory:");
  if (seed) seedDemoData(db);
  const server = createApp(db).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  async function request(method, path, { body, token, raw } = {}) {
    const headers = {};
    if (body !== undefined || raw !== undefined) headers["content-type"] = "application/json";
    if (token) headers.authorization = `Bearer ${token}`;
    const response = await fetch(`${base}${path}`, {
      method,
      headers,
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const text = await response.text();
    return {
      status: response.status,
      body: text ? JSON.parse(text) : null,
      headers: response.headers,
    };
  }

  return { db, base, request, close: () => new Promise((resolve) => server.close(resolve)) };
}

async function login(request, login, password = "123456") {
  const response = await request("POST", "/api/auth/login", { body: { login, password } });
  assert.equal(response.status, 200, JSON.stringify(response.body));
  return response.body;
}

function gigPayload(overrides = {}) {
  return {
    title: "Разборка витрины после выставки",
    pay: 1800,
    payType: "task",
    category: "loaders",
    format: "offline",
    place: "Красная Пресня",
    area: "Калининградская область",
    city: "Москва",
    peopleNeeded: 2,
    paymentTerms: "Оплата после смены",
    transportConditions: "Доставка от вокзала",
    accessConditions: "Нужен паспорт для пропуска",
    dayOffset: 2,
    start: "10:00",
    end: "14:00",
    schedule: "Вторник, 10:00–14:00, вход со двора",
    summary: "Четыре часа на разборку витрины и упаковку образцов",
    description:
      "Разбираем витрину после выставки: складываем образцы в коробки, снимаем полки, упаковываем хрупкое в плёнку. Инвентарь и перчатки на месте, работаем вдвоём с менеджером.",
    requirements: ["18 лет", "Аккуратность"],
    tags: ["Разовые задачи", "Без опыта"],
    contactPhone: "+7 495 000-00-00",
    ...overrides,
  };
}

function dateInputAfter(dayOffset) {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

test("healthz отвечает и база на месте", async () => {
  const { request, close } = await startServer();
  try {
    const response = await request("GET", "/healthz");
    assert.equal(response.status, 200);
    assert.equal(response.body.status, "ok");
  } finally {
    await close();
  }
});

test("матчинг Telegram-подписки учитывает город, категорию, оплату и активность", () => {
  const gig = { city: "Светлогорск", category: "delivery", pay: 2800 };
  assert.equal(matchGigToSubscription(gig, { city: "", category: "", min_pay: 0, is_active: 1 }), true);
  assert.equal(matchGigToSubscription(gig, { city: "Светлогорск", category: "delivery", min_pay: 2500, is_active: 1 }), true);
  assert.equal(matchGigToSubscription(gig, { city: "Калининград", category: "", min_pay: 0, is_active: 1 }), false);
  assert.equal(matchGigToSubscription(gig, { city: "", category: "cleaning", min_pay: 0, is_active: 1 }), false);
  assert.equal(matchGigToSubscription(gig, { city: "", category: "", min_pay: 3000, is_active: 1 }), false);
  assert.equal(matchGigToSubscription(gig, { city: "", category: "", min_pay: 0, is_active: 0 }), false);
});

test("Telegram push сообщает причину пропуска и число совпавших подписок", async () => {
  const db = openDatabase(":memory:");
  try {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO telegram_subscriptions (chat_id, city, category, min_pay, is_active, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run("chat-1", "Москва", "loaders", 1000, 1, now);
    const gig = { city: "Москва", category: "loaders", pay: 1800 };
    const missingToken = await notifyGigSubscribers(db, gig, { token: "" });
    assert.equal(missingToken.matchedCount, 1);
    assert.equal(missingToken.sentCount, 0);
    assert.equal(missingToken.pushSent, false);
    assert.equal(missingToken.skippedReason, "missing_token");

    const noMatches = await notifyGigSubscribers(
      db,
      { ...gig, city: "Светлогорск" },
      { token: "" },
    );
    assert.equal(noMatches.matchedCount, 0);
    assert.equal(noMatches.pushSent, false);
    assert.equal(noMatches.skippedReason, "no_matching_subscribers");
  } finally {
    db.close();
  }
});

test("Telegram link code одноразово привязывает чат к профилю", async () => {
  const { request, close, db } = await startServer();
  const previousToken = process.env.TELEGRAM_BOT_TOKEN;
  const previousUsername = process.env.TELEGRAM_BOT_USERNAME;
  const originalFetch = globalThis.fetch;
  try {
    process.env.TELEGRAM_BOT_TOKEN = "test-token";
    process.env.TELEGRAM_BOT_USERNAME = "@smena_test_bot";
    const { token } = await login(request, "seeker@demo.ru");
    const before = await request("GET", "/api/profile/telegram", { token });
    assert.equal(before.status, 200);
    assert.equal(before.body.linked, false);

    const link = await request("POST", "/api/profile/telegram/link", { token });
    assert.equal(link.status, 201);
    assert.match(link.body.url, /^https:\/\/t\.me\/smena_test_bot\?start=/);
    const code = new URL(link.body.url).searchParams.get("start");
    assert.ok(code);
    assert.equal(db.prepare("SELECT user_id FROM telegram_link_codes WHERE code = ?").get(code).user_id, 16);

    globalThis.fetch = async (input, init) => {
      if (String(input).startsWith("https://api.telegram.org/")) {
        return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return originalFetch(input, init);
    };
    await processTelegramUpdate(db, "test-token", {
      update_id: 1,
      message: { chat: { id: 987654 }, from: { username: "test_worker" }, text: `/start ${code}` },
    });

    const linked = db.prepare("SELECT user_id, username, is_active FROM telegram_subscriptions WHERE chat_id = ?").get("987654");
    assert.equal(linked.user_id, 16);
    assert.equal(linked.username, "test_worker");
    assert.equal(linked.is_active, 1);
    assert.ok(db.prepare("SELECT used_at FROM telegram_link_codes WHERE code = ?").get(code).used_at);

    await processTelegramUpdate(db, "test-token", {
      update_id: 2,
      message: { chat: { id: 987655 }, from: { username: "other" }, text: `/start ${code}` },
    });
    assert.equal(db.prepare("SELECT chat_id FROM telegram_subscriptions WHERE chat_id = ?").get("987655"), undefined);
    assert.equal((await request("GET", "/api/profile/telegram", { token })).body.linked, true);
    assert.equal(startTelegramBot(db, { token: "" }), null);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = previousToken;
    if (previousUsername === undefined) delete process.env.TELEGRAM_BOT_USERNAME;
    else process.env.TELEGRAM_BOT_USERNAME = previousUsername;
    await close();
  }
});

test("создание подработки рассылает Telegram только подходящим активным подпискам", async () => {
  const { request, close, db } = await startServer();
  const previousToken = process.env.TELEGRAM_BOT_TOKEN;
  const previousUrl = process.env.PUBLIC_APP_URL;
  const originalFetch = globalThis.fetch;
  const sentMessages = [];
  try {
    process.env.TELEGRAM_BOT_TOKEN = "test-token";
    process.env.PUBLIC_APP_URL = "https://smena.example";
    const now = new Date().toISOString();
    const insert = db.prepare(
      `INSERT INTO telegram_subscriptions (chat_id, city, category, min_pay, is_active, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    insert.run("chat-match", "Москва", "loaders", 1500, 1, now);
    insert.run("chat-city-mismatch", "Светлогорск", "loaders", 0, 1, now);
    insert.run("chat-category-mismatch", "Москва", "delivery", 0, 1, now);
    insert.run("chat-inactive", "", "", 0, 0, now);

    globalThis.fetch = async (input, init) => {
      if (String(input).startsWith("https://api.telegram.org/")) {
        sentMessages.push(JSON.parse(init.body));
        return new Response(JSON.stringify({ ok: true, result: { message_id: sentMessages.length } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return originalFetch(input, init);
    };

    const employer = await login(request, "employer@demo.ru");
    const seeker = await login(request, "seeker@demo.ru");
    db.prepare(
      `INSERT INTO telegram_subscriptions (chat_id, user_id, is_active, updated_at)
       VALUES (?, ?, 0, ?), (?, ?, 0, ?)`,
    ).run("chat-employer", employer.user.id, now, "chat-worker", seeker.user.id, now);
    const created = await request("POST", "/api/gigs", {
      token: employer.token,
      body: gigPayload({ title: "Новая смена для Telegram" }),
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    await new Promise((resolve) => setTimeout(resolve, 10));

    assert.equal(sentMessages.length, 1);
    assert.equal(sentMessages[0].chat_id, "chat-match");
    assert.match(sentMessages[0].text, /Новая смена для Telegram/);
    assert.match(sentMessages[0].text, /Москва/);
    assert.match(sentMessages[0].text, /Нужно человек: 2/);
    assert.match(sentMessages[0].text, /smena\.example/);

    await request("POST", `/api/gigs/${created.body.gig.id}/apply`, { token: seeker.token });
    await request("POST", `/api/gigs/${created.body.gig.id}/payout`, {
      token: employer.token,
      body: { workerId: seeker.user.id },
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(sentMessages.length, 3);
    assert.equal(sentMessages[1].chat_id, "chat-employer");
    assert.match(sentMessages[1].text, /Новый отклик/);
    assert.equal(sentMessages[2].chat_id, "chat-worker");
    assert.match(sentMessages[2].text, /отметил смену/);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
    else process.env.TELEGRAM_BOT_TOKEN = previousToken;
    if (previousUrl === undefined) delete process.env.PUBLIC_APP_URL;
    else process.env.PUBLIC_APP_URL = previousUrl;
    await close();
  }
});

test("подсказки адресов передают поиск Photon и возвращают только адреса России", async () => {
  const { request, close } = await startServer();
  const originalFetch = globalThis.fetch;
  let geocoderUrl;
  let geocoderHeaders;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith("https://photon.komoot.io/")) {
      geocoderUrl = new URL(String(input));
      geocoderHeaders = new Headers(init?.headers);
      return new Response(
        JSON.stringify({
          features: [
            {
              properties: {
                country: "Россия",
                countrycode: "RU",
                street: "Ленина",
                housenumber: "10",
                district: "Центральный район",
                city: "Светлогорск",
                state: "Калининградская область",
              },
            },
            { properties: { country: "Польша", countrycode: "PL", city: "Гданьск", name: "Центр" } },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return originalFetch(input, init);
  };

  try {
    const response = await request(
      "GET",
      `/api/locations/suggest?q=${encodeURIComponent("Центральный")}&city=${encodeURIComponent("Светлогорск")}`,
    );
    assert.equal(response.status, 200);
    assert.equal(response.body.suggestions.length, 1);
    assert.deepEqual(response.body.suggestions[0], {
      label: "Ленина 10, Центральный район, Светлогорск, Калининградская область",
      place: "Ленина 10",
      area: "Центральный район",
      city: "Светлогорск",
    });
    assert.equal(geocoderUrl.searchParams.get("lang"), "ru");
    assert.equal(geocoderUrl.searchParams.get("limit"), "6");
    assert.match(geocoderUrl.searchParams.get("bbox"), /^19\.63,/);
    assert.equal(geocoderUrl.searchParams.get("q"), "Центральный, Светлогорск, Россия");
    assert.match(geocoderHeaders.get("user-agent"), /SmenaJobSearch/);

    const invalid = await request("GET", "/api/locations/suggest?q=x");
    assert.equal(invalid.status, 400);
  } finally {
    globalThis.fetch = originalFetch;
    await close();
  }
});

test("Photon 400 логирует параметры и адреса Калининграда ищутся через Nominatim", async () => {
  const { request, close } = await startServer();
  const originalFetch = globalThis.fetch;
  const originalWarn = console.warn;
  const warnings = [];
  let photonUrl;
  let nominatimUrl;
  let nominatimHeaders;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === "photon.komoot.io") {
      photonUrl = url;
      return new Response("Invalid bbox parameter", { status: 400 });
    }
    if (url.hostname === "nominatim.openstreetmap.org") {
      nominatimUrl = url;
      nominatimHeaders = new Headers(init?.headers);
      return new Response(
        JSON.stringify([
          {
            name: "улица Ленина",
            address: {
              road: "улица Ленина",
              house_number: "12",
              suburb: "Центральный район",
              city: "Калининград",
              state: "Калининградская область",
              country_code: "ru",
            },
          },
        ]),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return originalFetch(input, init);
  };
  console.warn = (message) => warnings.push(JSON.parse(message));

  try {
    const response = await request(
      "GET",
      `/api/locations/suggest?q=${encodeURIComponent("Ленина")}&city=${encodeURIComponent("Калининград")}`,
    );
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.deepEqual(response.body.suggestions[0], {
      label: "улица Ленина 12, Центральный район, Калининград, Калининградская область",
      place: "улица Ленина 12",
      area: "Центральный район",
      city: "Калининград",
    });
    assert.equal(photonUrl.searchParams.get("q"), "Ленина, Калининград, Россия");
    assert.equal(nominatimUrl.searchParams.get("countrycodes"), "ru");
    assert.equal(nominatimUrl.searchParams.get("accept-language"), "ru");
    assert.match(nominatimHeaders.get("user-agent"), /SmenaJobSearch/);

    const photonDiagnostic = warnings.find((entry) => entry.service === "photon" && entry.status === 400);
    assert.deepEqual(photonDiagnostic.parameters, Object.fromEntries(photonUrl.searchParams.entries()));
    assert.equal(photonDiagnostic.response, "Invalid bbox parameter");
  } finally {
    globalThis.fetch = originalFetch;
    console.warn = originalWarn;
    await close();
  }
});

test("регистрация, дубликат логина и валидация", async () => {
  const { request, close } = await startServer();
  try {
    const created = await request("POST", "/api/auth/register", {
      body: { name: "Тест Тестов", login: "TEST@Example.RU", password: "secret123", role: "seeker" },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.user.login, "test@example.ru");
    assert.equal(created.body.user.role, "seeker");
    assert.ok(created.headers.get("set-cookie")?.includes("sid="));
    const token = created.body.token;

    const me = await request("GET", "/api/auth/me", { token });
    assert.equal(me.status, 200);
    assert.equal(me.body.user.name, "Тест Тестов");

    const guestSession = await request("GET", "/api/auth/session");
    assert.equal(guestSession.status, 200);
    assert.equal(guestSession.body.user, null);

    const signedSession = await request("GET", "/api/auth/session", { token });
    assert.equal(signedSession.status, 200);
    assert.equal(signedSession.body.user.login, "test@example.ru");

    const duplicate = await request("POST", "/api/auth/register", {
      body: { name: "Другой", login: "test@example.ru", password: "secret123", role: "employer" },
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.error.code, "login_taken");

    const invalid = await request("POST", "/api/auth/register", {
      body: { name: "A", login: "x", password: "123", role: "boss", extra: true },
    });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.body.error.code, "validation_error");
    for (const field of ["name", "login", "password", "role", "extra"]) {
      assert.ok(invalid.body.error.details[field], `нет ошибки по полю ${field}`);
    }
  } finally {
    await close();
  }
});

test("вход демо-аккаунтом, неверный пароль и выход", async () => {
  const { request, close } = await startServer();
  try {
    const { user, token } = await login(request, "seeker@demo.ru");
    assert.equal(user.name, "Алексей Смирнов");

    const wrong = await request("POST", "/api/auth/login", {
      body: { login: "seeker@demo.ru", password: "nope" },
    });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.body.error.code, "invalid_credentials");

    const logout = await request("POST", "/api/auth/logout", { token });
    assert.equal(logout.status, 204);

    const me = await request("GET", "/api/auth/me", { token });
    assert.equal(me.status, 401);
  } finally {
    await close();
  }
});

test("лента отдаёт открытые подработки разных городов с репутацией работодателя", async () => {
  const { request, close } = await startServer();
  try {
    const anonymous = await request("GET", "/api/gigs");
    assert.equal(anonymous.status, 200);
    assert.equal(anonymous.body.total, 22);
    const open = anonymous.body.gigs.filter((gig) => !gig.closed);
    assert.equal(open.length, 16);
    assert.equal(open.every((gig) => gig.responded === false), true);

    const kurier = anonymous.body.gigs.find((gig) => gig.id === "gig-kurier-vecher");
    assert.equal(kurier.employer.name, "Даркстор «Полка»");
    assert.equal(kurier.category, "delivery");
    assert.equal(kurier.employer.confirmedPayouts, 3);
    assert.equal(kurier.employer.verified, true);
    assert.equal(kurier.autoCloseOnReply, true);
    assert.equal(kurier.isOwner, false);
    assert.deepEqual(kurier.contact.phone, "+7 495 120-45-18");
    const svetlogorsk = anonymous.body.gigs.find((gig) => gig.id === "gig-vyezd-svetlogorsk");
    assert.equal(svetlogorsk.city, "Светлогорск");
    assert.equal(svetlogorsk.category, "handyman");
    assert.equal(svetlogorsk.workersNeeded, 1);
    assert.equal(svetlogorsk.area, "Калининградская область");

    const { token } = await login(request, "seeker@demo.ru");
    const withUser = await request("GET", "/api/gigs", { token });
    assert.equal(withUser.body.gigs.length, 22);

    const page = await request("GET", "/api/gigs?limit=5&offset=5");
    assert.equal(page.body.gigs.length, 5);
    assert.equal(page.body.limit, 5);
    assert.equal(page.body.offset, 5);

    const huge = await request("GET", "/api/gigs?limit=9999");
    assert.equal(huge.body.limit, 100);
  } finally {
    await close();
  }
});

test("отклик: доступ только соискателю, повторный — конфликт, автозакрытие и отмена", async () => {
  const { request, close } = await startServer();
  try {
    const employer = await login(request, "employer@demo.ru");
    const seeker = await login(request, "seeker@demo.ru");

    const byEmployer = await request("POST", "/api/gigs/gig-kurier-vecher/apply", {
      token: employer.token,
      body: { message: "я работодатель" },
    });
    assert.equal(byEmployer.status, 403);
    assert.equal(byEmployer.body.error.code, "forbidden");

    const applied = await request("POST", "/api/gigs/gig-kurier-vecher/apply", {
      token: seeker.token,
      body: { message: "Свободен сегодня, живу рядом." },
    });
    assert.equal(applied.status, 201);
    assert.equal(applied.body.gig.responded, true);
    assert.equal(applied.body.gig.closed, true);
    assert.equal(applied.body.application.message, "Свободен сегодня, живу рядом.");

    const again = await request("POST", "/api/gigs/gig-kurier-vecher/apply", {
      token: seeker.token,
    });
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, "gig_closed");

    const withdrawn = await request("DELETE", "/api/gigs/gig-kurier-vecher/apply", {
      token: seeker.token,
    });
    assert.equal(withdrawn.status, 200);
    assert.equal(withdrawn.body.gig.closed, false);
    assert.equal(withdrawn.body.gig.responded, false);

    const normal = await request("POST", "/api/gigs/gig-sborka-zakazov/apply", { token: seeker.token });
    assert.equal(normal.status, 201);
    assert.equal(normal.body.gig.closed, false);

    const duplicate = await request("POST", "/api/gigs/gig-sborka-zakazov/apply", { token: seeker.token });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.error.code, "already_applied");

    const anonymous = await request("POST", "/api/gigs/gig-sborka-zakazov/apply");
    assert.equal(anonymous.status, 401);

    const missing = await request("POST", "/api/gigs/gig-nope/apply", { token: seeker.token });
    assert.equal(missing.status, 404);
  } finally {
    await close();
  }
});

test("публикация: доступна любому вошедшему, валидация и запись в базу", async () => {
  const { request, close, db } = await startServer();
  try {
    const seeker = await login(request, "seeker@demo.ru");
    const asSeeker = await request("POST", "/api/gigs", {
      token: seeker.token,
      body: gigPayload({ title: "Смена от соискателя" }),
    });
    assert.equal(asSeeker.status, 201, JSON.stringify(asSeeker.body));
    assert.equal(asSeeker.body.gig.isOwner, true);

    const anonymous = await request("POST", "/api/gigs", { body: gigPayload() });
    assert.equal(anonymous.status, 401);

    const employer = await login(request, "employer@demo.ru");
    const created = await request("POST", "/api/gigs", { token: employer.token, body: gigPayload() });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.gig.title, "Разборка витрины после выставки");
    assert.equal(created.body.gig.hours, 4);
    assert.equal(created.body.gig.isOwner, true);
    assert.equal(created.body.gig.applicationsCount, 0);

    const stored = db.prepare("SELECT * FROM gigs WHERE id = ?").get(created.body.gig.id);
    assert.equal(stored.pay_amount, 1800);
    assert.equal(stored.auto_close_on_reply, 0);
    assert.deepEqual(JSON.parse(stored.tags), ["Разовые задачи", "Без опыта"]);
    assert.equal(stored.area, "Калининградская область");
    assert.equal(stored.people_needed, 2);
    assert.equal(stored.workers_needed, 2);
    assert.equal(created.body.gig.workersNeeded, 2);
    assert.equal(created.body.gig.category, "loaders");
    assert.equal(stored.transport_conditions, "Доставка от вокзала");

    const defaultWorkers = await request("POST", "/api/gigs", {
      token: employer.token,
      body: gigPayload({ title: "Задача с одним исполнителем", peopleNeeded: undefined }),
    });
    assert.equal(defaultWorkers.status, 201, JSON.stringify(defaultWorkers.body));
    assert.equal(defaultWorkers.body.gig.workersNeeded, 1);

    const feed = await request("GET", "/api/gigs?limit=100", { token: employer.token });
    assert.ok(feed.body.gigs.some((gig) => gig.id === created.body.gig.id));

    const badPay = await request("POST", "/api/gigs", {
      token: employer.token,
      body: gigPayload({ pay: 0 }),
    });
    assert.equal(badPay.status, 400);
    assert.ok(badPay.body.error.details.pay);

    const unknownField = await request("POST", "/api/gigs", {
      token: employer.token,
      body: gigPayload({ employerId: 1 }),
    });
    assert.equal(unknownField.status, 400);
    assert.ok(unknownField.body.error.details.employerId);

    const remote = await request("POST", "/api/gigs", {
      token: employer.token,
      body: gigPayload({ format: "remote", place: "" }),
    });
    assert.equal(remote.status, 201);
    assert.equal(remote.body.gig.place, "Удалённо");

    const badJson = await request("POST", "/api/gigs", { token: employer.token, raw: "{oops" });
    assert.equal(badJson.status, 400);
    assert.equal(badJson.body.error.code, "invalid_json");
  } finally {
    await close();
  }
});

test("создание смены принимает дату календаря и сохраняет локальное время", async () => {
  const { request, close, db } = await startServer();
  try {
    const employer = await login(request, "employer@demo.ru");
    const date = dateInputAfter(4);
    const created = await request("POST", "/api/gigs", {
      token: employer.token,
      body: gigPayload({ title: "Смена в выбранную дату", date, city: "Светлогорск", start: "09:30" }),
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.gig.dayOffset, 4);
    assert.equal(created.body.gig.city, "Светлогорск");

    const stored = db.prepare("SELECT starts_at FROM gigs WHERE id = ?").get(created.body.gig.id);
    assert.equal(stored.starts_at, new Date(`${date}T09:30:00`).toISOString());

    const invalid = await request("POST", "/api/gigs", {
      token: employer.token,
      body: gigPayload({ title: "Смена с некорректной датой", date: "2026-02-31" }),
    });
    assert.equal(invalid.status, 400);
    assert.ok(invalid.body.error.details.date);
  } finally {
    await close();
  }
});

test("лимит публикаций для нового аккаунта", async () => {
  const { request, close } = await startServer();
  try {
    const registered = await request("POST", "/api/auth/register", {
      body: { name: "Новый Работодатель", login: "new-employer@example.ru", password: "secret123", role: "employer" },
    });
    assert.equal(registered.status, 201);
    const token = registered.body.token;

    for (let index = 1; index <= 3; index += 1) {
      const created = await request("POST", "/api/gigs", {
        token,
        body: gigPayload({ title: `Разовая задача номер ${index}` }),
      });
      assert.equal(created.status, 201, JSON.stringify(created.body));
    }

    const fourth = await request("POST", "/api/gigs", {
      token,
      body: gigPayload({ title: "Четвёртая задача сверх лимита" }),
    });
    assert.equal(fourth.status, 429);
    assert.equal(fourth.body.error.code, "gig_limit_reached");
    assert.deepEqual(fourth.body.error.details, { limit: 3, active: 3 });
  } finally {
    await close();
  }
});

test("профиль соискателя: отклики, гиг и выплата", async () => {
  const { request, close } = await startServer();
  try {
    const { token } = await login(request, "seeker@demo.ru");
    await request("POST", "/api/gigs/gig-foto-tovarov/apply", {
      token,
      body: { message: "Есть портфолио, пришлю ссылку." },
    });

    const profile = await request("GET", "/api/profile", { token });
    assert.equal(profile.status, 200);
    assert.equal(profile.body.user.role, "seeker");
    assert.equal(profile.body.stats.responses, 1);
    const application = profile.body.applications[0];
    assert.equal(application.gig.id, "gig-foto-tovarov");
    assert.equal(application.gig.employer, "Мастерская «Тёплый свет»");
    assert.equal(application.payout, null);
    assert.equal(application.message, "Есть портфолио, пришлю ссылку.");

    const anonymous = await request("GET", "/api/profile");
    assert.equal(anonymous.status, 401);
  } finally {
    await close();
  }
});

test("двухстороннее подтверждение выплаты и фильтрация слишком ранней отметки", async () => {
  const { request, close, db } = await startServer();
  try {
    const employer = await login(request, "employer@demo.ru");
    const seeker = await login(request, "seeker@demo.ru");
    const created = await request("POST", "/api/gigs", {
      token: employer.token,
      body: gigPayload({ title: "Тестовая оплачиваемая смена", autoCloseOnReply: true }),
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const gigId = created.body.gig.id;
    const baselineWorkers = created.body.gig.employer.uniqueWorkersCount;

    const selfPayout = await request("POST", `/api/gigs/${gigId}/payout`, {
      token: employer.token,
      body: { workerId: employer.user.id },
    });
    assert.equal(selfPayout.status, 400);
    assert.equal(selfPayout.body.error.code, "self_payout");

    const applied = await request("POST", `/api/gigs/${gigId}/apply`, { token: seeker.token });
    assert.equal(applied.status, 201);

    const wrongRole = await request("POST", `/api/gigs/${gigId}/payout`, {
      token: seeker.token,
      body: { workerId: seeker.user.id },
    });
    assert.equal(wrongRole.status, 403);

    db.prepare("UPDATE gigs SET starts_at = ?, hours = 4 WHERE id = ?").run(
      new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      gigId,
    );
    const marked = await request("POST", `/api/gigs/${gigId}/payout`, {
      token: employer.token,
      body: { workerId: seeker.user.id },
    });
    assert.equal(marked.status, 201, JSON.stringify(marked.body));
    assert.equal(marked.body.payout.status, "claimed_by_employer");
    assert.equal(marked.body.payout.amount, created.body.gig.pay);

    const duplicate = await request("POST", `/api/gigs/${gigId}/payout`, {
      token: employer.token,
      body: { workerId: seeker.user.id },
    });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.error.code, "payout_already_claimed");

    const employerBeforeConfirmation = await request("GET", "/api/gigs?limit=100");
    const listed = employerBeforeConfirmation.body.gigs.find((gig) => gig.id === gigId);
    assert.equal(listed.employer.quickPayouts, 1);
    assert.equal(listed.employer.uniqueWorkersCount, baselineWorkers);
    assert.equal(listed.employer.reputationWarning, true);

    const workerProfile = await request("GET", "/api/profile", { token: seeker.token });
    const application = workerProfile.body.applications.find((item) => item.gig.id === gigId);
    assert.equal(application.payout.status, "claimed_by_employer");
    assert.equal(application.payout.tooFast, true);

    const forbiddenConfirmation = await request("POST", `/api/gigs/${gigId}/payout/confirm`, {
      token: employer.token,
    });
    assert.equal(forbiddenConfirmation.status, 403);

    const confirmed = await request("POST", `/api/gigs/${gigId}/payout/confirm`, { token: seeker.token });
    assert.equal(confirmed.status, 200);
    assert.equal(confirmed.body.payout.status, "confirmed_by_worker");
    assert.equal(confirmed.body.payout.tooFast, true);

    const confirmedAgain = await request("POST", `/api/gigs/${gigId}/payout/confirm`, { token: seeker.token });
    assert.equal(confirmedAgain.status, 409);
    assert.equal(confirmedAgain.body.error.code, "payout_already_confirmed");
  } finally {
    await close();
  }
});

test("репутация считает уникальных исполнителей и помечает повторные закрытия", async () => {
  const { request, close, db } = await startServer();
  try {
    const employer = await login(request, "employer@demo.ru");
    const seeker = await login(request, "seeker@demo.ru");
    const initialGig = await request("POST", "/api/gigs", {
      token: employer.token,
      body: gigPayload({ title: "Историческая смена первая", autoCloseOnReply: true }),
    });
    const baseline = initialGig.body.gig.employer;
    const createdIds = [];

    for (const title of ["Историческая смена первая", "Историческая смена вторая"]) {
      const created = title === "Историческая смена первая"
        ? initialGig
        : await request("POST", "/api/gigs", {
            token: employer.token,
            body: gigPayload({ title, autoCloseOnReply: true }),
          });
      assert.equal(created.status, 201, JSON.stringify(created.body));
      const gigId = created.body.gig.id;
      createdIds.push(gigId);
      const applied = await request("POST", `/api/gigs/${gigId}/apply`, { token: seeker.token });
      assert.equal(applied.status, 201);
      db.prepare("UPDATE gigs SET starts_at = ?, hours = 1 WHERE id = ?").run(
        new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
        gigId,
      );
      const marked = await request("POST", `/api/gigs/${gigId}/payout`, {
        token: employer.token,
        body: { workerId: seeker.user.id },
      });
      assert.equal(marked.status, 201, JSON.stringify(marked.body));
      const confirmed = await request("POST", `/api/gigs/${gigId}/payout/confirm`, { token: seeker.token });
      assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));
      assert.equal(confirmed.body.payout.tooFast, false);
    }

    const feed = await request("GET", "/api/gigs?limit=100");
    const employerStats = feed.body.gigs.find((gig) => createdIds.includes(gig.id)).employer;
    assert.equal(employerStats.uniqueWorkersCount, baseline.uniqueWorkersCount + 1);
    assert.equal(employerStats.confirmedPayouts, baseline.confirmedPayouts + 1);
    assert.ok(employerStats.repeatedPayouts >= baseline.repeatedPayouts + 1);
  } finally {
    await close();
  }
});

test("профиль работодателя: свои подработки, отклики и репутация", async () => {
  const { request, close } = await startServer();
  try {
    const seeker = await login(request, "seeker@demo.ru");
    const employer = await login(request, "employer@demo.ru");
    await request("POST", "/api/gigs/gig-sborka-zakazov/apply", {
      token: seeker.token,
      body: { message: "Готов выйти завтра." },
    });

    const profile = await request("GET", "/api/profile", { token: employer.token });
    assert.equal(profile.status, 200);
    assert.equal(profile.body.user.role, "employer");
    assert.ok(profile.body.stats.openGigs >= 2);
    assert.ok(profile.body.stats.closedGigs >= 1);
    assert.equal(profile.body.stats.confirmedPayouts, 3);

    const gig = profile.body.gigs.find((item) => item.id === "gig-sborka-zakazov");
    assert.equal(gig.applications.length, 1);
    assert.equal(gig.applications[0].worker.name, "Алексей Смирнов");
    assert.equal(gig.applications[0].message, "Готов выйти завтра.");
    assert.ok(gig.applicationsCount >= 1);
  } finally {
    await close();
  }
});

test("удаление подработки: только автор", async () => {
  const { request, close } = await startServer();
  try {
    const voskhod = await login(request, "voskhod@demo.ru");
    const forbidden = await request("DELETE", "/api/gigs/gig-kurier-vecher", { token: voskhod.token });
    assert.equal(forbidden.status, 403);

    const polka = await login(request, "employer@demo.ru");
    const created = await request("POST", "/api/gigs", { token: polka.token, body: gigPayload() });
    const removed = await request("DELETE", `/api/gigs/${created.body.gig.id}`, { token: polka.token });
    assert.equal(removed.status, 204);

    const gone = await request("GET", `/api/gigs/${created.body.gig.id}`);
    assert.equal(gone.status, 404);
    assert.equal(gone.body.error.code, "not_found");
  } finally {
    await close();
  }
});

test("смена роли: соискатель становится работодателем и может размещать", async () => {
  const { request, close } = await startServer();
  try {
    const registration = await request("POST", "/api/auth/register", {
      body: { name: "Новый Пользователь", login: "role_switch", password: "123456", role: "seeker", city: "Москва" },
    });
    assert.equal(registration.status, 201, JSON.stringify(registration.body));
    const { token } = registration.body;
    assert.equal(registration.body.user.role, "seeker");

    const published = await request("POST", "/api/gigs", { token, body: gigPayload() });
    assert.equal(published.status, 201, JSON.stringify(published.body));

    const ownProfile = await request("GET", "/api/profile", { token });
    assert.equal(ownProfile.status, 200);
    assert.ok(ownProfile.body.gigs.some((gig) => gig.id === published.body.gig.id));

    const badRole = await request("POST", "/api/profile/role", { token, body: { role: "admin" } });
    assert.equal(badRole.status, 400);

    const switched = await request("POST", "/api/profile/role", { token, body: { role: "employer" } });
    assert.equal(switched.status, 200, JSON.stringify(switched.body));
    assert.equal(switched.body.user.role, "employer");

    const created = await request("POST", "/api/gigs", { token, body: gigPayload() });
    assert.equal(created.status, 201, JSON.stringify(created.body));

    const back = await request("POST", "/api/profile/role", { token, body: { role: "seeker" } });
    assert.equal(back.body.user.role, "seeker");
  } finally {
    await close();
  }
});

test("лента не отдаёт 304: повторный запрос приходит с телом", async () => {
  const { base, request, close } = await startServer();
  try {
    const first = await request("GET", "/api/gigs?limit=100");
    assert.equal(first.status, 200);
    assert.ok(first.body.gigs.length > 0);
    assert.equal(first.headers.get("etag"), null);
    assert.match(first.headers.get("cache-control") ?? "", /no-store/);

    const second = await fetch(`${base}/api/gigs?limit=100`, {
      headers: { "if-none-match": 'W/"7779-ZwMNFd/1Q3a5ulMn8YbryEAHjng"' },
    });
    const secondText = await second.text();
    assert.equal(second.status, 200);
    assert.equal(JSON.parse(secondText).gigs.length, first.body.gigs.length);
  } finally {
    await close();
  }
});

test("неизвестный маршрут API отдаёт структуру ошибки", async () => {
  const { request, close } = await startServer({ seed: false });
  try {
    const response = await request("GET", "/api/nope");
    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, "not_found");
    assert.equal((await request("GET", "/api/gigs")).body.gigs.length, 0);
  } finally {
    await close();
  }
});
