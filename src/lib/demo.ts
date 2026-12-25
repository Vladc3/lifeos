// PUB-04 demo data for screenshots. Used only by scripts/demo.ts, never by the app.
// No runtime imports: Node runs the script directly (type stripping), and only
// type imports are erased.
import type { CategoryKind } from "../db/categories";
import type { TransferInput } from "../db/accounts";
import type { TransactionInput } from "../db/transactions";
import type { HabitInput } from "../db/habits";
import type { EventInput } from "./planner";

/** Demo limits by category name (haléře), chosen so the bars show all 3 colors. */
export const DEMO_LIMITS: Record<string, number> = {
  Jídlo: 600000,
  "Jídlo venku": 80000,
  Doprava: 80000,
  Zábava: 150000,
};

/** FIN-13: made-up accounts, the same three every new database starts with. */
export const DEMO_ACCOUNTS = [
  { id: 1, name: "Běžný", icon: "💳", opening_balance: 800000, everyday: 1 },
  { id: 2, name: "Hotovost", icon: "💵", opening_balance: 60000, everyday: 1 },
  { id: 3, name: "Spořicí", icon: "🐷", opening_balance: 2500000, everyday: 0 },
];

/**
 * Path of the DEV database, where plugin-sql keeps it (Tauri app_config_dir).
 * Refuses any identifier that is not the dev one (PUB-03): demo data must
 * never reach real data.
 */
export function devDbPath(
  platform: string,
  env: Record<string, string | undefined>,
  identifier: string,
): string {
  if (!identifier.endsWith(".dev"))
    throw new Error(
      `Demo data jdou jen do vývojové DB (identifier končí na .dev), ne do ${identifier}.`,
    );
  if (platform === "linux") {
    const base = env.XDG_CONFIG_HOME || (env.HOME && `${env.HOME}/.config`);
    if (!base) throw new Error("Chybí HOME, složku s daty nejde určit.");
    return `${base}/${identifier}/life-os.db`;
  }
  if (platform === "win32") {
    if (!env.APPDATA)
      throw new Error("Chybí APPDATA, složku s daty nejde určit.");
    return `${env.APPDATA}\\${identifier}\\life-os.db`;
  }
  throw new Error(`Systém ${platform} demo skript nepodporuje.`);
}

/** Demo texts in English (NFR-09). Default categories are translated by i18n/defaults. */
export const DEMO_EN: Record<string, string> = {
  Angličtina: "English class",
  "Porada týmu": "Team meeting",
  "Běh s Evou": "Run with Eva",
  Zubař: "Dentist",
  Koncert: "Concert",
  Hory: "Mountains",
  "Odevzdat projekt": "Hand in the project",
  "Připravit prezentaci": "Prepare the slides",
  Běžný: "Checking",
  Výplata: "Pay",
  "Fakturu mám z krku. Večer běh, hlava čistá.":
    "The invoice is finally out. Evening run, clear head.",
  "Dlouhý den, na vaření už nebyla síla.": "Long day, too tired to cook.",
  "Oběd s tátou, dlouho jsme se neviděli.":
    "Lunch with Dad, it had been a while.",
  "Dočetl jsem knihu, další mám připravenou.":
    "Finished my book, the next one is ready.",
  "Trénink nevyšel, aspoň procházka.":
    "Skipped the workout, went for a walk instead.",
  Hotovost: "Cash",
  Spořicí: "Savings",
  "měsíční jízdenka": "monthly ticket",
  faktura: "invoice",
  dárek: "gift",
  Předplatné: "Subscriptions",
  Dovolená: "Holiday",
  Kurz: "Course",
  Zábava: "Fun",
  "Bez utrácení": "No spending",
  Čtení: "Reading",
  "Jsem čtenář": "I am a reader",
  stran: "pages",
  "1 strana": "1 page",
  Trénink: "Workout",
  "Jsem sportovec": "I am an athlete",
  "10 minut pohybu": "10 minutes of movement",
  "Spánek do 23:00": "Asleep by 23:00",
  "do 23:30": "by 23:30",
  Učení: "Study",
  "15 minut": "15 minutes",
  "Zavolat do banky": "Call the bank",
  "Odeslat fakturu": "Send the invoice",
  "Koupit dárek": "Buy a gift",
  "Projít rozpočet": "Go through the budget",
  "Učení každý den, dva tréninky.": "Studied every day, two workouts.",
  "Pozdě do postele.": "Late to bed.",
  "Telefon v 22:00 pryč.": "Phone away at 22:00.",
  "Čtení skoro denně.": "Read almost every day.",
  "Moc jídla venku.": "Ate out too often.",
  "Uvařit si v neděli na dva dny.": "Cook for two days on Sunday.",
  "Založený rozpočet a první návyky.": "Set up a budget and the first habits.",
  "Vynechaný trénink.": "Skipped a workout.",
  "Trénovat hned po škole.": "Train right after school.",
};

const MONEY = [
  "amount",
  "target_amount",
  "base_value",
  "monthly_deposit",
  "opening_balance",
];

/** The same demo in English, with a tenth of the crowns as euros. */
export function englishDemo<T>(data: T): T {
  return JSON.parse(JSON.stringify(data), (key, value: unknown) =>
    typeof value === "string"
      ? (DEMO_EN[value] ?? value)
      : typeof value === "number" && MONEY.includes(key)
        ? value / 10
        : value,
  ) as T;
}

interface DemoCategory {
  id: number;
  name: string;
  kind: CategoryKind;
}

interface Rule {
  category: string;
  // day of month, month position (0 = two months ago, 2 = this month)
  on: (day: number, month: number) => boolean;
  amount: (day: number, month: number) => number;
  note?: string;
}

// Made-up spending of a student. No randomness: the same day gives the same data.
const RULES: Rule[] = [
  {
    category: "Jídlo",
    on: (day) => day % 2 === 0,
    amount: (day, month) => 15000 + ((day * 37 + month * 11) % 25) * 1000,
  },
  {
    category: "Jídlo venku",
    on: (day) => day % 6 === 3,
    amount: (day) => 21900 + (day % 3) * 4000,
  },
  {
    category: "Doprava",
    on: (day) => day === 1,
    amount: () => 55000,
    note: "měsíční jízdenka",
  },
  { category: "Doprava", on: (day) => day % 9 === 4, amount: () => 4900 },
  {
    category: "Zábava",
    on: (day) => day === 12 || day === 22,
    amount: (_day, month) => 34900 + month * 5000,
  },
  { category: "Sport a gym", on: (day) => day === 2, amount: () => 89000 },
  {
    category: "Oblečení",
    on: (day, month) => day === 15 && month === 0,
    amount: () => 129000,
  },
  { category: "Ostatní", on: (day) => day === 20, amount: () => 15000 },
  {
    category: "Práce / zakázky",
    on: (day) => day === 25,
    amount: () => 400000,
    note: "faktura",
  },
  {
    category: "Ostatní příjmy",
    on: (day, month) => day === 18 && month === 1,
    amount: () => 50000,
    note: "dárek",
  },
];

const pad = (n: number) => String(n).padStart(2, "0");

const shiftedMonth = (today: string, delta: number) => {
  const [year, month] = today.split("-").map(Number);
  const index = year * 12 + (month - 1) + delta;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
};

/** Transactions for the current month up to today and the 2 months before. */
export function demoTransactions(
  today: string,
  categories: DemoCategory[],
): TransactionInput[] {
  const ids = new Map(categories.map((c) => [c.name, c.id]));
  const [year, month, todayDay] = today.split("-").map(Number);
  const result: TransactionInput[] = [];

  for (let position = 0; position < 3; position++) {
    const index = year * 12 + (month - 1) - (2 - position);
    const y = Math.floor(index / 12);
    const m = (index % 12) + 1;
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const lastDay = position === 2 ? todayDay : daysInMonth;

    for (let day = 1; day <= lastDay; day++) {
      for (const rule of RULES) {
        const categoryId = ids.get(rule.category);
        if (categoryId === undefined || !rule.on(day, position)) continue;
        result.push({
          date: `${y}-${pad(m)}-${pad(day)}`,
          amount: rule.amount(day, position),
          category_id: categoryId,
          note: rule.note ?? null,
          account_id: rule.category === "Jídlo venku" ? 2 : 1,
        });
      }
    }
  }
  return result;
}

/** FIN-14: cash for eating out and saving after the payday, this and 2 months before. */
export function demoTransfers(today: string): TransferInput[] {
  return [-2, -1, 0]
    .flatMap((delta) => {
      const month = shiftedMonth(today, delta);
      const from = { from_account_id: 1, note: null };
      return [
        { ...from, date: `${month}-03`, amount: 120000, to_account_id: 2 },
        { ...from, date: `${month}-26`, amount: 500000, to_account_id: 3 },
      ];
    })
    .filter((transfer) => transfer.date <= today);
}

export interface DemoRecurring {
  name: string;
  amount: number;
  category_id: number;
  day_of_month: number;
  first_month: string;
}

/** Plan F4, E13: days 5 and 10 have no other demo rows. The app generates the transactions. */
export function demoRecurring(
  today: string,
  categories: DemoCategory[],
): DemoRecurring[] {
  return [
    {
      category: "Předplatné",
      name: "Předplatné",
      amount: 25900,
      day_of_month: 5,
    },
    {
      category: "Práce / zakázky",
      name: "Výplata",
      amount: 1200000,
      day_of_month: 10,
    },
  ].flatMap(({ category, ...payment }) =>
    categories
      .filter((c) => c.name === category)
      .map((c) => ({
        ...payment,
        category_id: c.id,
        first_month: shiftedMonth(today, -2),
      })),
  );
}

export interface DemoGoal {
  type: "saving" | "limit" | "no_spend";
  name: string;
  icon: string;
  target_amount: number | null;
  target_days: number | null;
  category_id: number | null;
  deadline: string | null;
  priority: number;
  deposits: { date: string; amount: number }[];
}

/** Dates are the 1st of a month: "today + 6 months" would overflow on the 31st. */
export function demoGoals(
  today: string,
  categories: DemoCategory[],
): DemoGoal[] {
  const fun = categories.find((c) => c.name === "Zábava");
  const none = { target_days: null, category_id: null };
  return [
    {
      ...none,
      type: "saving",
      name: "Dovolená",
      icon: "🏖️",
      target_amount: 3000000,
      deadline: `${shiftedMonth(today, 6)}-01`,
      priority: 1,
      deposits: [{ date: `${shiftedMonth(today, -1)}-01`, amount: 500000 }],
    },
    {
      ...none,
      type: "saving",
      name: "Kurz",
      icon: "🎓",
      target_amount: 200000,
      deadline: `${shiftedMonth(today, -1)}-01`,
      priority: 2,
      deposits: [{ date: `${shiftedMonth(today, -1)}-01`, amount: 150000 }],
    },
    ...(fun
      ? [
          {
            ...none,
            type: "limit" as const,
            name: "Zábava",
            icon: "🎮",
            target_amount: 150000,
            category_id: fun.id,
            deadline: null,
            priority: 3,
            deposits: [],
          },
        ]
      : []),
    {
      ...none,
      type: "no_spend",
      name: "Bez utrácení",
      icon: "🌿",
      target_amount: null,
      target_days: 10,
      deadline: null,
      priority: 4,
      deposits: [],
    },
  ];
}

export interface DemoInvestment {
  name: string;
  icon: string;
  base_value: number;
  monthly_deposit: number;
}

export function demoInvestments(): DemoInvestment[] {
  return [
    { name: "ETF", icon: "📈", base_value: 4000000, monthly_deposit: 200000 },
  ];
}

export interface DemoHabit {
  habit: HabitInput & {
    start_date: string;
    phase: "building" | "established";
  };
  logs: { date: string; status: "done" | "minimum"; value: number | null }[];
}

const shift = (date: string, days: number) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};
const weekday = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1; // 1 = Monday
};
const base: Omit<HabitInput, "name" | "icon" | "type" | "frequency"> = {
  identity: null,
  target_value: null,
  unit: null,
  days_mask: null,
  weekly_target: null,
  anchor: null,
  min_version: null,
  min_value: null,
};
function daysFrom(from: string, to: string, keep: (date: string) => boolean) {
  const dates: string[] = [];
  for (let date = from; date <= to; date = shift(date, 1))
    if (keep(date)) dates.push(date);
  return dates;
}

/**
 * PUB-04 demo habits (plan F3, E10): Čtení with a 30-day streak, Trénink an
 * established weekly habit, Spánek at risk, Učení building but ready to be
 * established. 3 building = the CALC-06 limit is respected.
 */
export function demoHabits(today: string): DemoHabit[] {
  const yesterday = shift(today, -1);
  const reading = shift(today, -30);
  const sleep = shift(today, -20);
  const study = shift(today, -70);
  const thisMonday = shift(today, 1 - weekday(today));
  const training = shift(thisMonday, -12 * 7);
  return [
    {
      habit: {
        ...base,
        name: "Čtení",
        identity: "Jsem čtenář",
        icon: "📖",
        type: "count",
        target_value: 10,
        unit: "stran",
        frequency: "daily",
        min_version: "1 strana",
        min_value: 1,
        start_date: reading,
        phase: "building",
      },
      logs: daysFrom(reading, yesterday, () => true).map((date, i) =>
        i % 7 === 3
          ? { date, status: "minimum", value: 4 }
          : { date, status: "done", value: 10 },
      ),
    },
    {
      habit: {
        ...base,
        name: "Trénink",
        identity: "Jsem sportovec",
        icon: "🏋️",
        type: "duration",
        target_value: 45,
        unit: "min",
        frequency: "weekly_count",
        weekly_target: 4,
        min_version: "10 minut pohybu",
        min_value: 10,
        start_date: training,
        phase: "established",
      },
      // Mon, Tue, Thu, Sat every full week; this week stays empty for K12
      logs: daysFrom(training, shift(thisMonday, -1), (date) =>
        [1, 2, 4, 6].includes(weekday(date)),
      ).map((date) => ({ date, status: "done", value: 45 })),
    },
    {
      habit: {
        ...base,
        name: "Spánek do 23:00",
        icon: "😴",
        type: "check",
        frequency: "daily",
        min_version: "do 23:30",
        start_date: sleep,
        phase: "building",
      },
      // yesterday missed: at risk (K5)
      logs: daysFrom(sleep, shift(today, -2), () => true).map((date, i) => ({
        date,
        status: i % 5 === 2 ? "minimum" : "done",
        value: null,
      })),
    },
    {
      habit: {
        ...base,
        name: "Učení",
        identity: "Jsem čtenář",
        icon: "🎓",
        type: "duration",
        target_value: 90,
        unit: "min",
        frequency: "days",
        days_mask: 0b0001111, // Po–Čt
        min_version: "15 minut",
        min_value: 15,
        start_date: study,
        phase: "building", // becomes established on the next sync (K9)
      },
      logs: daysFrom(study, yesterday, (date) => weekday(date) <= 4).map(
        (date) => ({ date, status: "done", value: 90 }),
      ),
    },
  ];
}

/** PUB-04 tasks (plan F5, K2): two undone from yesterday to carry over. */
export function demoTasks(
  today: string,
): { date: string; title: string; done: boolean; position: number }[] {
  const yesterday = shift(today, -1);
  return [
    { date: yesterday, title: "Zavolat do banky", done: false, position: 1 },
    { date: yesterday, title: "Odeslat fakturu", done: true, position: 2 },
    { date: yesterday, title: "Koupit dárek", done: false, position: 3 },
    { date: today, title: "Projít rozpočet", done: false, position: 1 },
    {
      date: shift(today, 4),
      title: "Připravit prezentaci",
      done: false,
      position: 1,
    },
  ];
}

/** PUB-04 calendar (KAL-04): a few weeks around today. Weekdays, so it looks real. */
export function demoEvents(today: string): EventInput[] {
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const monday = shift(today, -weekday);
  const on = (
    title: string,
    day: number, // from Monday of this week
    start: string | null = null,
    end: string | null = null,
    more: Partial<EventInput> = {},
  ): EventInput => ({
    title,
    date: shift(monday, day),
    start,
    end,
    repeat: null,
    until: null,
    remind: null,
    ...more,
  });
  return [
    on("Angličtina", -27, "17:00", "18:30", { repeat: "weekly" }),
    on("Porada týmu", -28, "09:00", "09:30", { repeat: "weekly" }),
    on("Běh s Evou", -23, "09:30", "10:30", { repeat: "weekly" }),
    on("Zubař", -5, "08:15", "09:00"),
    on("Koncert", 5, "19:30", "22:00"),
    on("Hory", 11, null, null, { repeat: "daily", until: shift(monday, 13) }),
    on("Odevzdat projekt", 9, "12:00"),
  ];
}

/** PUB-04 diary (DEN-01): the last days, today stays to be written. */
export function demoJournal(today: string) {
  const days: [string, number | null, number | null][] = [
    ["Fakturu mám z krku. Večer běh, hlava čistá.", 4, 4],
    ["Dlouhý den, na vaření už nebyla síla.", 2, 1],
    ["Oběd s tátou, dlouho jsme se neviděli.", 5, 3],
    ["", 3, 3],
    ["Dočetl jsem knihu, další mám připravenou.", 4, 3],
    ["Trénink nevyšel, aspoň procházka.", 3, 2],
  ];
  return days.map(([text, mood, energy], i) => ({
    date: shift(today, -(i + 1)),
    text,
    mood,
    energy,
  }));
}

/** PUB-04 reviews (REV-03): the last three weeks, this one stays to be written. */
export function demoReviews(today: string) {
  const texts = [
    [
      "Učení každý den, dva tréninky.",
      "Pozdě do postele.",
      "Telefon v 22:00 pryč.",
    ],
    [
      "Čtení skoro denně.",
      "Moc jídla venku.",
      "Uvařit si v neděli na dva dny.",
    ],
    [
      "Založený rozpočet a první návyky.",
      "Vynechaný trénink.",
      "Trénovat hned po škole.",
    ],
  ];
  const monday = shift(
    today,
    -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7),
  );
  return texts.map(([went_well, went_badly, change_next], i) => ({
    week_start: shift(monday, -7 * (i + 1)),
    went_well,
    went_badly,
    change_next,
  }));
}
