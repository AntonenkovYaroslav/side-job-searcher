import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const viteBin = resolve(here, "../node_modules/vite/bin/vite.js");

if (!existsSync(viteBin)) {
  console.error("Не найден Vite. Сначала выполните: npm install");
  process.exit(1);
}

// API на отдельном порту: Vite проксирует /api на него. Порт задаём через env —
// запись «PORT=3001 node ...» в командной строке не работает в Windows.
const children = [
  spawn(process.execPath, [resolve(here, "index.mjs")], {
    stdio: "inherit",
    env: { ...process.env, PORT: "3001" },
  }),
  spawn(process.execPath, [viteBin, "--host", "0.0.0.0", "--port", "3000"], {
    stdio: "inherit",
    env: { ...process.env, SMENA_API_EXTERNAL: "1" },
  }),
];

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  setTimeout(() => process.exit(code), 300);
}

for (const child of children) {
  child.on("exit", (code) => {
    if (!stopping) stop(code ?? 1);
  });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
process.on("SIGHUP", () => stop(0));
