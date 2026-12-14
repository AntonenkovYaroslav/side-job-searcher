import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createApp } from "./app.mjs";
import { openDatabase } from "./db.mjs";
import { seedDemoData } from "./seed.mjs";
import { startTelegramBot } from "./telegramBot.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(here, "../.env");
if (existsSync(envPath)) process.loadEnvFile(envPath);

const dbPath = process.env.DB_PATH ?? resolve(here, "data.db");
const port = Number(process.env.PORT ?? 3000);
const distDir = resolve(here, "../dist");

mkdirSync(dirname(dbPath), { recursive: true });

const db = openDatabase(dbPath);
const { seeded } = seedDemoData(db);
if (seeded) console.log(JSON.stringify({ level: "info", message: "demo data seeded", dbPath }));

const app = createApp(db);
const telegramBot = startTelegramBot(db);
console.log(JSON.stringify({
  level: "info",
  message: telegramBot ? "telegram bot started" : "telegram bot disabled: missing token",
}));

// Собранный фронтенд отдаём тем же сервером: в продакшене /api и страница на одном origin.
// Метка в <head> сообщает клиенту, что рядом живой API: статический хостинг её не отдаёт,
// и страница сразу работает в демо-режиме, не дёргая /api вхолостую.
const spaIndex = resolve(distDir, "index.html");
if (existsSync(spaIndex)) {
  const indexHtml = readFileSync(spaIndex, "utf8").replace(
    "</head>",
    '<meta name="smena-api" content="live" /></head>',
  );
  app.use(express.static(distDir, { index: false, maxAge: "1h" }));
  app.get(/^\/(?!api).*/, (_request, response) => response.type("html").send(indexHtml));
}

const server = app.listen(port, () => {
  console.log(JSON.stringify({ level: "info", message: "server listening", port, dbPath, spa: existsSync(spaIndex) }));
});

function shutdown(signal) {
  console.log(JSON.stringify({ level: "info", message: "shutting down", signal }));
  void telegramBot?.stop();
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
