import { nowIso, transaction } from "./db.mjs";

export const WORK_CATEGORIES = [
  { value: "loaders", label: "Грузчики" },
  { value: "handyman", label: "Разнорабочие" },
  { value: "construction", label: "Стройка и ремонт" },
  { value: "delivery", label: "Доставка и курьеры" },
  { value: "cleaning", label: "Уборка" },
  { value: "other", label: "Другое" },
];

function categoryValue(subscription) {
  return subscription.category ?? "";
}

function cityValue(subscription) {
  return subscription.city ?? "";
}

function minimumPay(subscription) {
  return Number(subscription.min_pay ?? subscription.minPay ?? 0);
}

export function matchGigToSubscription(gig, subscription) {
  const active = subscription.is_active ?? subscription.isActive ?? true;
  if (!active || (cityValue(subscription) && cityValue(subscription) !== gig.city)) return false;
  if (categoryValue(subscription) && categoryValue(subscription) !== gig.category) return false;
  return Number(gig.pay ?? gig.pay_amount ?? 0) >= minimumPay(subscription);
}

function telegramUrl(token, method) {
  return `https://api.telegram.org/bot${token}/${method}`;
}

async function telegramRequest(token, method, body, signal) {
  const response = await fetch(telegramUrl(token, method), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const result = await response.json();
  if (!response.ok || !result.ok) {
    throw new Error(`Telegram ${method} failed: ${result.description ?? response.statusText}`);
  }
  return result.result;
}

export async function sendTelegramMessage(token, chatId, text, replyMarkup) {
  return telegramRequest(token, "sendMessage", {
    chat_id: String(chatId),
    text,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    disable_web_page_preview: true,
  });
}

export async function notifyLinkedUser(db, userId, text, token = process.env.TELEGRAM_BOT_TOKEN) {
  if (!token) return 0;
  const chats = db
    .prepare("SELECT chat_id FROM telegram_subscriptions WHERE user_id = ?")
    .all(userId);
  const results = await Promise.allSettled(chats.map(({ chat_id }) => sendTelegramMessage(token, chat_id, text)));
  const failures = results.filter((result) => result.status === "rejected");
  if (failures.length) {
    throw new AggregateError(
      failures.map((result) => result.reason),
      `Не удалось отправить ${failures.length} личных уведомлений Telegram`,
    );
  }
  return chats.length;
}

export async function notifyGigSubscribers(
  db,
  gig,
  {
    token = process.env.TELEGRAM_BOT_TOKEN,
    publicAppUrl = process.env.PUBLIC_APP_URL ?? "",
  } = {},
) {
  const subscriptions = db.prepare("SELECT * FROM telegram_subscriptions WHERE is_active = 1").all();
  const matched = subscriptions.filter((subscription) => matchGigToSubscription(gig, subscription));
  if (!matched.length) {
    return {
      matchedCount: 0,
      sentCount: 0,
      pushSent: false,
      failedCount: 0,
      skippedReason: "no_matching_subscribers",
      errors: [],
    };
  }
  if (!token) {
    return {
      matchedCount: matched.length,
      sentCount: 0,
      pushSent: false,
      failedCount: 0,
      skippedReason: "missing_token",
      errors: [],
    };
  }

  const location = gig.format === "remote"
    ? "Удалённо"
    : [gig.area, gig.place, gig.city].filter(Boolean).join(", ");
  const category = WORK_CATEGORIES.find((item) => item.value === gig.category)?.label ?? "Другое";
  const date = new Date(gig.starts_at).toLocaleString("ru-RU", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
  const link = publicAppUrl ? `\n<a href="${escapeHtml(publicAppUrl.replace(/\/+$/, ""))}">Открыть на сайте</a>` : "";
  const text = [
    `<b>${escapeHtml(gig.title)}</b>`,
    `${escapeHtml(category)} · ${Number(gig.pay).toLocaleString("ru-RU")} ₽`,
    `${escapeHtml(location)}`,
    `${escapeHtml(date)} · ${escapeHtml(gig.start_time ?? gig.start)}–${escapeHtml(gig.end_time ?? gig.end)}`,
    `Нужно человек: ${Number(gig.workers_needed ?? gig.people_needed ?? gig.workersNeeded ?? 1)}`,
  ].join("\n") + link;

  const results = await Promise.allSettled(
    matched.map((subscription) =>
      telegramRequest(token, "sendMessage", {
        chat_id: subscription.chat_id,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    ),
  );
  const failures = results.filter((result) => result.status === "rejected");
  const sentCount = results.length - failures.length;
  return {
    matchedCount: matched.length,
    sentCount,
    pushSent: sentCount > 0,
    failedCount: failures.length,
    skippedReason:
      failures.length === 0
        ? null
        : sentCount === 0
          ? "telegram_api_error"
          : "partial_delivery",
    errors: failures.map((result) =>
      result.reason instanceof Error ? result.reason.message : String(result.reason),
    ),
  };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function citiesFromDb(db) {
  return db
    .prepare("SELECT DISTINCT city FROM gigs WHERE trim(city) <> '' ORDER BY city COLLATE NOCASE")
    .all()
    .map((row) => row.city);
}

function subscriptionFor(db, chatId) {
  return db.prepare("SELECT * FROM telegram_subscriptions WHERE chat_id = ?").get(String(chatId));
}

function formatFilters(subscription) {
  const category = WORK_CATEGORIES.find((item) => item.value === subscription.category)?.label ?? "Все типы";
  return [
    `Город: ${subscription.city || "Все города"}`,
    `Тип работ: ${category}`,
    `Минимальная оплата: ${Number(subscription.min_pay).toLocaleString("ru-RU")} ₽`,
    `Уведомления о новых сменах: ${subscription.is_active ? "включены" : "выключены"}`,
  ].join("\n");
}

function mainMenu(subscription) {
  return {
    inline_keyboard: [
      [
        { text: `Город: ${subscription.city || "Все города"}`, callback_data: "choose_city" },
        { text: `Тип: ${WORK_CATEGORIES.find((item) => item.value === subscription.category)?.label ?? "Все типы"}`, callback_data: "choose_category" },
      ],
      [
        {
          text: subscription.is_active ? "Выключить уведомления" : "Включить уведомления",
          callback_data: "toggle_notifications",
        },
        { text: "Мои настройки", callback_data: "show_filters" },
      ],
    ],
  };
}

async function sendMenu(db, token, chatId, text = "Настройте уведомления о новых сменах.") {
  const subscription = subscriptionFor(db, chatId);
  if (!subscription) return;
  await sendTelegramMessage(token, chatId, `${text}\n\n${formatFilters(subscription)}`, mainMenu(subscription));
}

async function handleStart(db, token, message) {
  const chatId = String(message.chat.id);
  const username = message.from?.username ?? "";
  const code = message.text.trim().split(/\s+/, 2)[1];
  let statusMessage = "Бот готов присылать подходящие подработки.";

  if (code) {
    const userIdForCode = transaction(db, () => {
      const linkCode = db
        .prepare("SELECT user_id, expires_at, used_at FROM telegram_link_codes WHERE code = ?")
        .get(code);
      if (!linkCode || linkCode.used_at || new Date(linkCode.expires_at).getTime() <= Date.now()) return null;
      const consumed = db
        .prepare("UPDATE telegram_link_codes SET used_at = ? WHERE code = ? AND used_at IS NULL")
        .run(nowIso(), code);
      if (Number(consumed.changes) !== 1) return null;
      db.prepare(
        `INSERT INTO telegram_subscriptions (chat_id, user_id, username, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(chat_id) DO UPDATE SET
           user_id = excluded.user_id, username = excluded.username,
           is_active = 1, updated_at = excluded.updated_at`,
      ).run(chatId, linkCode.user_id, username, nowIso());
      return linkCode.user_id;
    });
    if (userIdForCode === null) {
      await sendTelegramMessage(token, chatId, "Ссылка привязки недействительна или уже использована. Создайте новую в профиле на сайте.");
      return;
    }
    statusMessage = "Аккаунт на сайте привязан. Бот готов присылать подходящие подработки.";
  } else {
    db.prepare(
      `INSERT INTO telegram_subscriptions (chat_id, username, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(chat_id) DO UPDATE SET username = excluded.username, updated_at = excluded.updated_at`,
    ).run(chatId, username, nowIso());
  }

  await sendMenu(db, token, chatId, statusMessage);
}

async function handleCallback(db, token, callback) {
  const chatId = String(callback.message?.chat?.id ?? "");
  const [action, value] = String(callback.data ?? "").split(":");
  await telegramRequest(token, "answerCallbackQuery", { callback_query_id: callback.id });
  if (!chatId) return;

  if (action === "choose_city") {
    const cities = citiesFromDb(db);
    const keyboard = [[{ text: "Все города", callback_data: "set_city:all" }]];
    for (let index = 0; index < cities.length; index += 2) {
      keyboard.push(
        cities.slice(index, index + 2).map((city, offset) => ({
          text: city,
          callback_data: `set_city:${index + offset}`,
        })),
      );
    }
    await sendTelegramMessage(token, chatId, "Выберите город:", { inline_keyboard: keyboard });
    return;
  }

  if (action === "choose_category") {
    const keyboard = [[{ text: "Все типы", callback_data: "set_category:all" }]];
    for (let index = 0; index < WORK_CATEGORIES.length; index += 2) {
      keyboard.push(
        WORK_CATEGORIES.slice(index, index + 2).map((category) => ({
          text: category.label,
          callback_data: `set_category:${category.value}`,
        })),
      );
    }
    await sendTelegramMessage(token, chatId, "Выберите тип работ:", { inline_keyboard: keyboard });
    return;
  }

  if (action === "set_city") {
    const cities = citiesFromDb(db);
    const city = value === "all" ? "" : cities[Number(value)];
    if (city === undefined) {
      await sendTelegramMessage(token, chatId, "Список городов изменился. Откройте настройки и выберите город ещё раз.");
      return;
    }
    db.prepare("UPDATE telegram_subscriptions SET city = ?, updated_at = ? WHERE chat_id = ?")
      .run(city, nowIso(), chatId);
  } else if (action === "set_category") {
    const category = value === "all" ? "" : value;
    if (category && !WORK_CATEGORIES.some((item) => item.value === category)) return;
    db.prepare("UPDATE telegram_subscriptions SET category = ?, updated_at = ? WHERE chat_id = ?")
      .run(category, nowIso(), chatId);
  } else if (action === "toggle_notifications") {
    db.prepare("UPDATE telegram_subscriptions SET is_active = 1 - is_active, updated_at = ? WHERE chat_id = ?")
      .run(nowIso(), chatId);
  } else if (action !== "show_filters") {
    return;
  }

  await sendMenu(db, token, chatId);
}

export async function processTelegramUpdate(db, token, update) {
  if (update.callback_query) {
    await handleCallback(db, token, update.callback_query);
    return;
  }
  const message = update.message;
  const text = message?.text?.trim();
  if (!text || !message.chat?.id) return;
  const command = text.split(/\s+/, 1)[0].split("@", 1)[0].toLowerCase();
  if (command === "/start") {
    await handleStart(db, token, message);
  } else if (command === "/filters") {
    const chatId = String(message.chat.id);
    if (!subscriptionFor(db, chatId)) {
      await sendTelegramMessage(token, chatId, "Сначала отправьте /start.");
    } else {
      await sendMenu(db, token, chatId, "Ваши текущие настройки:");
    }
  } else {
    await sendTelegramMessage(token, message.chat.id, "Доступные команды: /start и /filters.");
  }
}

export function startTelegramBot(
  db,
  {
    token = process.env.TELEGRAM_BOT_TOKEN,
    pollTimeoutSeconds = 25,
  } = {},
) {
  if (!token) return null;
  let stopped = false;
  let offset = 0;
  let controller = null;

  async function poll() {
    while (!stopped) {
      controller = new AbortController();
      try {
        const updates = await telegramRequest(
          token,
          "getUpdates",
          { offset, timeout: pollTimeoutSeconds, allowed_updates: ["message", "callback_query"] },
          controller.signal,
        );
        for (const update of updates) {
          offset = update.update_id + 1;
          try {
            await processTelegramUpdate(db, token, update);
          } catch (error) {
            console.error(JSON.stringify({
              level: "error",
              service: "telegram",
              updateId: update.update_id,
              message: error instanceof Error ? error.message : String(error),
            }));
          }
        }
      } catch (error) {
        if (stopped) break;
        console.error(JSON.stringify({
          level: "error",
          service: "telegram",
          message: error instanceof Error ? error.message : String(error),
        }));
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  }

  const polling = poll();
  return {
    stop() {
      stopped = true;
      controller?.abort();
      return polling;
    },
  };
}
