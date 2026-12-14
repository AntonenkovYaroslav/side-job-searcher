import { DatabaseSync } from "node:sqlite";

const MIGRATIONS = [
  {
    id: "001_init",
    sql: `
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        login TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('seeker', 'employer')),
        city TEXT NOT NULL DEFAULT 'Москва',
        created_at TEXT NOT NULL,
        verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1))
      );

      CREATE TABLE sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL
      );
      CREATE INDEX sessions_user_id ON sessions(user_id);

      CREATE TABLE gigs (
        id TEXT PRIMARY KEY,
        employer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        pay_amount INTEGER NOT NULL CHECK (pay_amount > 0),
        pay_unit TEXT NOT NULL CHECK (pay_unit IN ('shift', 'hour', 'task')),
        format TEXT NOT NULL CHECK (format IN ('offline', 'remote')),
        place TEXT NOT NULL,
        city TEXT NOT NULL DEFAULT 'Москва',
        starts_at TEXT NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        hours REAL NOT NULL DEFAULT 1,
        schedule TEXT NOT NULL,
        summary TEXT NOT NULL,
        description TEXT NOT NULL,
        requirements TEXT NOT NULL DEFAULT '[]',
        tags TEXT NOT NULL DEFAULT '[]',
        urgent INTEGER NOT NULL DEFAULT 0 CHECK (urgent IN (0, 1)),
        no_experience INTEGER NOT NULL DEFAULT 0 CHECK (no_experience IN (0, 1)),
        same_day_pay INTEGER NOT NULL DEFAULT 0 CHECK (same_day_pay IN (0, 1)),
        auto_close_on_reply INTEGER NOT NULL DEFAULT 0 CHECK (auto_close_on_reply IN (0, 1)),
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
        contact_name TEXT NOT NULL DEFAULT '',
        contact_phone TEXT NOT NULL DEFAULT '',
        contact_note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE INDEX gigs_employer ON gigs(employer_id);
      CREATE INDEX gigs_status_starts ON gigs(status, starts_at);
      CREATE INDEX gigs_created ON gigs(created_at DESC);
      CREATE INDEX gigs_format ON gigs(format);
      CREATE INDEX gigs_pay ON gigs(pay_amount);

      CREATE TABLE applications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        gig_id TEXT NOT NULL REFERENCES gigs(id) ON DELETE CASCADE,
        worker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        message TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'withdrawn', 'hired')),
        created_at TEXT NOT NULL,
        UNIQUE (gig_id, worker_id)
      );
      CREATE INDEX applications_worker ON applications(worker_id);
      CREATE INDEX applications_gig ON applications(gig_id, status);

      CREATE TABLE payouts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        gig_id TEXT NOT NULL REFERENCES gigs(id) ON DELETE CASCADE,
        employer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        worker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        amount INTEGER NOT NULL CHECK (amount > 0),
        employer_marked_paid_at TEXT,
        worker_confirmed_at TEXT,
        status TEXT NOT NULL CHECK (status IN ('claimed_by_employer', 'confirmed_by_worker'))
      );
      CREATE INDEX payouts_employer ON payouts(employer_id, status);
      CREATE INDEX payouts_worker ON payouts(worker_id, status);
      CREATE INDEX payouts_gig ON payouts(gig_id);
    `,
  },
  {
    id: "002_gig_details",
    sql: `
      ALTER TABLE gigs ADD COLUMN area TEXT NOT NULL DEFAULT '';
      ALTER TABLE gigs ADD COLUMN people_needed INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE gigs ADD COLUMN payment_terms TEXT NOT NULL DEFAULT '';
      ALTER TABLE gigs ADD COLUMN transport_conditions TEXT NOT NULL DEFAULT '';
      ALTER TABLE gigs ADD COLUMN access_conditions TEXT NOT NULL DEFAULT '';
    `,
  },
  {
    id: "003_gig_categories_telegram",
    sql: `
      ALTER TABLE gigs ADD COLUMN category TEXT NOT NULL DEFAULT 'other';
      ALTER TABLE gigs ADD COLUMN workers_needed INTEGER NOT NULL DEFAULT 1;
      UPDATE gigs SET category = CASE
        WHEN lower(title || ' ' || tags) LIKE '%курьер%'
          OR lower(title || ' ' || tags) LIKE '%доставк%' THEN 'delivery'
        WHEN lower(title || ' ' || tags) LIKE '%грузчик%'
          OR lower(title || ' ' || tags) LIKE '%разгруз%' THEN 'loaders'
        WHEN lower(title || ' ' || tags) LIKE '%строител%'
          OR lower(title || ' ' || tags) LIKE '%ремонт%' THEN 'construction'
        WHEN lower(title || ' ' || tags) LIKE '%уборк%'
          OR lower(title || ' ' || tags) LIKE '%клининг%' THEN 'cleaning'
        WHEN lower(title || ' ' || tags) LIKE '%разнорабоч%' THEN 'handyman'
        ELSE 'other'
      END;
      UPDATE gigs SET workers_needed = people_needed;
      CREATE INDEX gigs_category ON gigs(category);
      CREATE INDEX gigs_city_category ON gigs(city, category);

      CREATE TABLE telegram_subscriptions (
        chat_id TEXT PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        username TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        category TEXT NOT NULL DEFAULT '',
        min_pay INTEGER NOT NULL DEFAULT 0 CHECK (min_pay >= 0),
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        updated_at TEXT NOT NULL
      );
      CREATE INDEX telegram_subscriptions_user ON telegram_subscriptions(user_id);
      CREATE INDEX telegram_subscriptions_active ON telegram_subscriptions(is_active, city, category);

      CREATE TABLE telegram_link_codes (
        code TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        used_at TEXT
      );
      CREATE INDEX telegram_link_codes_user ON telegram_link_codes(user_id);
    `,
  },
];

/** Открывает базу (файл или :memory:) и применяет миграции один раз. */
export function openDatabase(filename) {
  const db = new DatabaseSync(filename);
  db.exec("PRAGMA foreign_keys = ON");
  if (filename !== ":memory:") db.exec("PRAGMA journal_mode = WAL");
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    id TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`);
  const applied = new Set(db.prepare("SELECT id FROM schema_migrations").all().map((row) => row.id));
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.id)) continue;
    db.exec("BEGIN");
    try {
      db.exec(migration.sql);
      db.prepare("INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)").run(
        migration.id,
        new Date().toISOString(),
      );
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  return db;
}

export function nowIso() {
  return new Date().toISOString();
}

/** Транзакция вокруг нескольких записей: fn получает управление, ошибка откатывает всё. */
export function transaction(db, fn) {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
