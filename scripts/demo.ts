/// <reference types="node" />
// PUB-04: `npm run demo` (English, euros) or `npm run demo -- cs` fills the DEV database with made-up data for screenshots.
// Never touches real data: the path comes from the dev identifier only (PUB-03).
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  DEMO_ACCOUNTS,
  DEMO_LIMITS,
  demoEvents,
  demoGoals,
  demoHabits,
  demoInvestments,
  demoRecurring,
  demoJournal,
  demoReviews,
  demoTasks,
  demoTransactions,
  demoTransfers,
  devDbPath,
  englishDemo,
} from "../src/lib/demo.ts";
import { DEFAULT_CATEGORIES, defaultRenames } from "../src/i18n/defaults.ts";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const language = process.argv[2] ?? "en";
if (language !== "en" && language !== "cs")
  fail(`Demo umí en a cs, ne ${language}.`);
const inLanguage = <T>(data: T): T =>
  language === "en" ? englishDemo(data) : data;

const root = new URL("../", import.meta.url);
// tauri.conf.json is the dev config; the release one is never read here.
const { identifier } = JSON.parse(
  readFileSync(new URL("src-tauri/tauri.conf.json", root), "utf8"),
) as { identifier: string };
const path = devDbPath(process.platform, process.env, identifier);

if (!existsSync(path))
  fail(`${path} neexistuje. Nejdřív jednou spusť npm run tauri dev.`);

// Only the app runs migrations (sqlx records them), so the DB must be up to date.
const latest = Math.max(
  ...readdirSync(new URL("src-tauri/migrations/", root))
    .filter((f) => f.endsWith(".sql"))
    .map((f) => Number(f.split("_")[0])),
);
const db = new DatabaseSync(path);
const applied = db
  .prepare("SELECT max(version) AS v FROM _sqlx_migrations WHERE success = 1")
  .get() as { v: number | null };
if (applied.v !== latest)
  fail(
    `DB má migrace do verze ${applied.v}, kód do ${latest}. Spusť npm run tauri dev a pak znovu npm run demo.`,
  );

// Outside the transaction on purpose: the rules below need the ids by name.
for (const { table, name, from } of defaultRenames(language))
  if (table === "categories")
    db.prepare(
      "UPDATE OR IGNORE categories SET name = ? WHERE name IN (?, ?, ?, ?)",
    ).run(name, ...from);

const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
const rows = db
  .prepare(
    "SELECT id, name, kind FROM categories WHERE archived_at IS NULL ORDER BY id",
  )
  .all() as { id: number; name: string; kind: "expense" | "income" }[];
// The demo rules know the categories by their Czech names.
const czech = (name: string) =>
  DEFAULT_CATEGORIES.cs[DEFAULT_CATEGORIES[language].indexOf(name)] ?? name;
const categories = rows.map((c) => ({ ...c, name: czech(c.name) }));
const transactions = inLanguage(demoTransactions(today, categories));
const recurring = inLanguage(demoRecurring(today, categories));
const goals = inLanguage(demoGoals(today, categories));
const investments = inLanguage(demoInvestments());
const habits = inLanguage(demoHabits(today));

// One connection, so a plain transaction is safe here (unlike plugin-sql's pool).
db.exec("BEGIN");
try {
  // Plan F4, E13: runs too, otherwise the months would never be generated again.
  db.exec("DELETE FROM recurring_runs");
  db.exec("DELETE FROM transactions");
  db.exec("DELETE FROM recurring");
  db.exec("DELETE FROM goal_deposits");
  db.exec("DELETE FROM goals");
  db.exec("DELETE FROM investment_deposits");
  db.exec("DELETE FROM investments");
  // Everything above pointed to the accounts, so they can be made anew.
  db.exec("DELETE FROM transfers");
  db.exec("DELETE FROM accounts");
  const addAccount = db.prepare(
    "INSERT INTO accounts (id, name, icon, opening_balance, everyday) VALUES (?, ?, ?, ?, ?)",
  );
  for (const a of inLanguage(DEMO_ACCOUNTS))
    addAccount.run(a.id, a.name, a.icon, a.opening_balance, a.everyday);
  const addTransfer = db.prepare(
    "INSERT INTO transfers (date, amount, from_account_id, to_account_id) VALUES (?, ?, ?, ?)",
  );
  for (const t of inLanguage(demoTransfers(today)))
    addTransfer.run(t.date, t.amount, t.from_account_id, t.to_account_id);
  db.exec("UPDATE categories SET monthly_budget = 0");
  const limit = db.prepare(
    "UPDATE categories SET monthly_budget = ? WHERE id = ?",
  );
  const share = language === "en" ? 10 : 1; // like englishDemo
  for (const { id, name } of categories)
    if (DEMO_LIMITS[name]) limit.run(DEMO_LIMITS[name] / share, id);
  // CALC-14: the money on Dnes counts from the balances, so no monthly ceiling.
  db.exec("DELETE FROM settings WHERE key = 'monthly_budget'");
  const insert = db.prepare(
    "INSERT INTO transactions (date, amount, category_id, note, account_id) VALUES (?, ?, ?, ?, ?)",
  );
  for (const t of transactions)
    insert.run(t.date, t.amount, t.category_id, t.note, t.account_id ?? 1);
  const addRecurring = db.prepare(
    "INSERT INTO recurring (name, amount, category_id, day_of_month, first_month) VALUES (?, ?, ?, ?, ?)",
  );
  for (const r of recurring)
    addRecurring.run(
      r.name,
      r.amount,
      r.category_id,
      r.day_of_month,
      r.first_month,
    );
  const addGoal = db.prepare(
    "INSERT INTO goals (type, name, icon, target_amount, target_days, category_id, deadline, priority) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  );
  const addDeposit = db.prepare(
    "INSERT INTO goal_deposits (goal_id, date, amount) VALUES (?, ?, ?)",
  );
  for (const g of goals) {
    const { lastInsertRowid } = addGoal.run(
      g.type,
      g.name,
      g.icon,
      g.target_amount,
      g.target_days,
      g.category_id,
      g.deadline,
      g.priority,
    );
    for (const d of g.deposits)
      addDeposit.run(lastInsertRowid, d.date, d.amount);
  }
  const addInvestment = db.prepare(
    "INSERT INTO investments (name, icon, base_value, monthly_deposit) VALUES (?, ?, ?, ?)",
  );
  for (const i of investments)
    addInvestment.run(i.name, i.icon, i.base_value, i.monthly_deposit);
  // PUB-04 habits (plan F3, E10): children first because of the foreign keys.
  db.exec("DELETE FROM habit_logs");
  db.exec("DELETE FROM habit_pauses");
  db.exec("DELETE FROM habits");
  const addHabit = db.prepare(
    `INSERT INTO habits (name, icon, identity, type, target_value, unit, frequency, days_mask,
       weekly_target, anchor, min_version, min_value, phase, start_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const addLog = db.prepare(
    "INSERT INTO habit_logs (habit_id, date, status, value) VALUES (?, ?, ?, ?)",
  );
  for (const { habit: h, logs } of habits) {
    const { lastInsertRowid } = addHabit.run(
      h.name,
      h.icon,
      h.identity,
      h.type,
      h.target_value,
      h.unit,
      h.frequency,
      h.days_mask,
      h.weekly_target,
      h.anchor,
      h.min_version,
      h.min_value,
      h.phase,
      h.start_date,
    );
    for (const log of logs)
      addLog.run(lastInsertRowid, log.date, log.status, log.value);
  }
  // HAB-10 (plan F5, T9): its days are computed from the demo expenses.
  db.prepare(
    `INSERT INTO habits (name, icon, type, frequency, start_date, auto_rule)
     VALUES (?, '💸', 'check', 'daily', date(?, '-30 days'), 'no_spend')`,
  ).run(language === "en" ? "No-spend day" : "Den bez utrácení", today);
  db.exec("DELETE FROM daily_tasks");
  const addTask = db.prepare(
    "INSERT INTO daily_tasks (date, title, done, position) VALUES (?, ?, ?, ?)",
  );
  for (const t of inLanguage(demoTasks(today)))
    addTask.run(t.date, t.title, t.done ? 1 : 0, t.position);
  db.exec("DELETE FROM events");
  const addEvent = db.prepare(
    `INSERT INTO events (title, date, start_time, end_time, repeat, until)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const e of inLanguage(demoEvents(today)))
    addEvent.run(e.title, e.date, e.start, e.end, e.repeat, e.until);
  db.exec("DELETE FROM weekly_reviews");
  const addReview = db.prepare(
    "INSERT INTO weekly_reviews (week_start, went_well, went_badly, change_next) VALUES (?, ?, ?, ?)",
  );
  for (const r of inLanguage(demoReviews(today)))
    addReview.run(r.week_start, r.went_well, r.went_badly, r.change_next);
  db.exec("DELETE FROM journal_entries");
  const addEntry = db.prepare(
    "INSERT INTO journal_entries (date, text, mood, energy) VALUES (?, ?, ?, ?)",
  );
  for (const e of inLanguage(demoJournal(today)))
    addEntry.run(e.date, e.text, e.mood, e.energy);
  // ONB-01: demo data is a used DB, the wizard would only be in the way.
  db.exec(
    "INSERT INTO settings (key, value) VALUES ('onboarding_done', '1') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  );
  const setting = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  );
  setting.run("language", language);
  setting.run("currency", language === "en" ? "EUR" : "CZK");
  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  fail(`Demo data se nepodařilo zapsat (běží app?): ${String(error)}`);
}

console.log(
  `Vloženo ${transactions.length} smyšlených transakcí do ${path}. Restartuj app.`,
);
