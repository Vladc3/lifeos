import { useEffect, useState, type CSSProperties } from "react";
import {
  categoriesOver,
  loadMoneyToday,
  payChecked,
  payToCheck,
  type MoneyToday,
} from "../../db/moneyToday";
import { generateRecurring } from "../../db/recurring";
import { spentByDay, type Transaction } from "../../db/transactions";
import type { Db } from "../../db/types";
import { ui } from "../../i18n";
import { budgetSplit } from "../../lib/dailyLimit";
import { addDays, formatDate, formatDay, isoWeekday } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import { AnimatedMoney } from "../AnimatedMoney";

const t = ui.finance.moneyToday;

/**
 * DNE-03, CALC-14: how much there is for today. Generating recurring payments
 * first makes Dnes, the start screen, fulfil FIN-05 "at launch".
 */
export function MoneyCard(props: {
  db: Db;
  today: string;
  dataVersion: number;
  onNewExpense: () => void;
  onOpenFinance: () => void;
  onEdit: (transaction: Transaction) => void;
}) {
  const { db, today, dataVersion } = props;
  // null = no balance and no ceiling; undefined = still loading
  const [money, setMoney] = useState<MoneyToday | null | undefined>();
  const [week, setWeek] = useState<{ date: string; spent: number }[]>([]);
  const [over, setOver] = useState<{ name: string; over: number }[]>([]);
  const [pay, setPay] = useState<Transaction | null>(null); // FIN-17
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    async function load() {
      // CALC-11 first, so the balances have the new payments (plan F4, E2).
      const generated = await generateRecurring(db, today).then(
        () => true,
        (cause: unknown) => {
          console.error(cause); // the message below cannot say why
          return false;
        },
      );
      if (!generated) {
        if (current) setError(ui.recurring.generateError);
        return;
      }
      const dates = [6, 5, 4, 3, 2, 1, 0].map((back) => addDays(today, -back));
      const [value, spent, overLimit, booked] = await Promise.all([
        loadMoneyToday(db, today),
        spentByDay(db, addDays(today, -6), today),
        categoriesOver(db, today),
        payToCheck(db, today),
      ]);
      if (!current) return;
      setMoney(value);
      setOver(overLimit);
      setPay(booked);
      setWeek(dates.map((date) => ({ date, spent: spent[date] ?? 0 })));
      setError(null);
    }
    load().catch(() => current && setError(ui.loadError));
    return () => {
      current = false;
    };
  }, [db, today, dataVersion]);

  return (
    <section
      aria-labelledby="money-today-heading"
      // The height is held while loading, so the cards below don't jump.
      className={`panel ${money === undefined && !error ? "min-h-40" : ""}`}
    >
      <div className="flex items-center justify-between gap-4">
        <h2 id="money-today-heading" className="label">
          {money ? heading(money) : t.title}
        </h2>
        {/* DNE-06: opens FIN-01, the same dialog as Ctrl+N. */}
        <button type="button" className="btn" onClick={props.onNewExpense}>
          {ui.today.newExpense}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-danger">
          {error}
        </p>
      )}
      {money && <Today money={money} week={week} />}
      {pay && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p>
            {t.payBooked(
              pay.note ?? "",
              formatMoney(pay.amount),
              formatDate(pay.date),
            )}
          </p>
          <button
            type="button"
            className="btn"
            onClick={() =>
              void payChecked(db, pay.id).then(
                () => payToCheck(db, today).then(setPay),
                () => setError(ui.saveError),
              )
            }
          >
            {t.payRight}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => props.onEdit(pay)}
          >
            {t.payWrong}
          </button>
        </div>
      )}
      {over.length > 0 && (
        <p className="mt-3 text-sm text-warning">
          {t.categoriesOver(
            over.map((c) => `${c.name} ${formatMoney(c.over)}`).join(", "),
          )}
        </p>
      )}
      {money === null && (
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <p className="text-text-muted">{t.empty}</p>
          <button type="button" className="btn" onClick={props.onOpenFinance}>
            {t.fill}
          </button>
        </div>
      )}
    </section>
  );
}

function heading({ plan, source, payday }: MoneyToday): string {
  if (plan.state === "left") return t.title;
  if (plan.state === "over") return t.over;
  if (source === "budget") return t.ceilingOver;
  return payday ? t.short : t.shortMonth;
}

function Today(props: {
  money: MoneyToday;
  week: { date: string; spent: number }[];
}) {
  const { money, week } = props;
  const { plan, source, payday, budget } = money;
  const byBudget = source === "budget" && budget;
  const amount =
    plan.state === "left"
      ? plan.left
      : plan.state === "over"
        ? plan.over
        : plan.missing;
  const notes = [
    payday && !byBudget
      ? t.untilPayday(formatDate(payday), money.days)
      : t.untilMonthEnd(byBudget ? budget.daysLeft : money.days),
    ui.finance.spentTodayNote(
      formatMoney(byBudget ? budget.spentToday : money.spentToday),
    ),
  ];
  const paid = byBudget ? budget.paidToday : money.paidToday;
  if (paid > 0) notes.push(ui.finance.paidTodayNote(formatMoney(paid)));
  const hint = byBudget
    ? money.hasBalances
      ? t.ceilingDecides
      : t.ceilingOnly
    : !payday
      ? t.addPay
      : money.unknown > 0
        ? t.someUnknown
        : null;
  return (
    <>
      <p
        className={`mt-1 text-3xl font-semibold tracking-tight whitespace-nowrap ${plan.state === "short" ? "text-danger" : plan.state === "over" ? "text-warning" : ""}`}
      >
        <AnimatedMoney value={amount} />
      </p>
      {plan.state === "over" && (
        <p className="mt-1">{t.tomorrow(formatMoney(plan.tomorrow))}</p>
      )}
      <p className="mt-1 text-sm text-text-muted">{notes.join(" · ")}</p>
      <details className="mt-3 text-sm text-text-muted">
        <summary className="w-fit cursor-pointer rounded-md transition-colors duration-150 hover:text-text">
          {t.how}
        </summary>
        <Split money={money} />
        {hint && <p className="mt-3">{hint}</p>}
        <dl className="my-5 space-y-1">
          {steps(money).map(([label, value], i) => (
            <div key={i} className="flex justify-between gap-4">
              <dt>{label}</dt>
              <dd className="whitespace-nowrap">{value}</dd>
            </div>
          ))}
        </dl>
        <LastDays days={week} />
      </details>
    </>
  );
}

/** The calculation line by line. The lines always add up, below zero too. */
function steps(money: MoneyToday): [string, string][] {
  const { plan, source, budget, days, spentToday } = money;
  const minus = (amount: number) => `− ${formatMoney(amount)}`;
  const byBudget = source === "budget" && budget;
  const start: [string, number] = byBudget
    ? [t.ceiling, budget.budget]
    : [spentToday > 0 ? t.accountsBefore : t.accounts, money.money];
  const taken: [string, number][] = byBudget
    ? [
        [t.spentBefore, budget.spentBefore + budget.paidToday],
        [t.reserved, budget.reserved - budget.paidToday],
      ]
    : [
        ...money.bills.map((b): [string, number] => [
          `${b.name}, ${formatDate(b.date)}`,
          b.amount,
        ]),
        [t.setAside, money.setAside],
      ];
  const free = taken.reduce((left, [, amount]) => left - amount, start[1]);
  const today = byBudget ? budget.spentToday : spentToday;
  return [
    [start[0], formatMoney(start[1])],
    ...taken
      .filter(([, amount]) => amount > 0)
      .map(([label, amount]): [string, string] => [label, minus(amount)]),
    [
      byBudget ? t.ceilingFree : plan.state === "short" ? t.free : t.toSplit,
      formatMoney(free),
    ],
    ...(plan.state === "short"
      ? []
      : [
          [
            t.perDay(byBudget ? budget.daysLeft : days),
            formatMoney(plan.perDay),
          ] as [string, string],
        ]),
    ...(today > 0
      ? [
          [ui.finance.spentTodayNote(formatMoney(today)), ""] as [
            string,
            string,
          ],
        ]
      : []),
  ];
}

/** Where the money (or the month's ceiling) goes: taken, set aside and free. */
function Split({ money }: { money: MoneyToday }) {
  const { source, budget } = money;
  const byBudget = source === "budget" && budget;
  const total = byBudget ? budget.budget : money.money;
  const first = byBudget
    ? budget.spentBefore + budget.spentToday + budget.paidToday
    : money.bills.reduce((sum, b) => sum + b.amount, 0);
  const second = byBudget ? budget.reserved - budget.paidToday : money.setAside;
  const today = byBudget ? 0 : money.spentToday; // the ceiling has it in "spent"
  const share = budgetSplit(Math.max(1, total), first, second);
  const parts = [
    [byBudget ? t.spent : t.bills, first, "bg-text"],
    [byBudget ? t.reserved : t.setAside, second, "bg-text/40"],
    [
      byBudget ? t.ceilingFree : t.free,
      total - first - second - today,
      "bg-text/12",
    ],
  ] as const;
  return (
    <div className="mt-4">
      <div
        aria-hidden
        className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-text/12"
      >
        <div
          className="bar bg-text"
          style={{ "--value": `${share.spent}%` } as CSSProperties}
        />
        <div
          className="bar bg-text/40"
          style={{ "--value": `${share.reserved}%` } as CSSProperties}
        />
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-sm">
        {parts.map(([label, amount, dot]) => (
          <div key={label} className="flex items-center gap-2">
            <span aria-hidden className={`size-2 rounded-full ${dot}`} />
            <dt className="text-text-muted">{label}</dt>
            <dd className={amount < 0 ? "text-danger" : ""}>
              {formatMoney(amount)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Spending of the last 7 days, today last and brightest. */
function LastDays({ days }: { days: { date: string; spent: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.spent));
  const total = days.reduce((sum, d) => sum + d.spent, 0);
  return (
    <div>
      <p className="label mb-2">{ui.finance.lastDays}</p>
      <div
        role="img"
        aria-label={ui.finance.lastDaysTotal(formatMoney(total))}
        className="flex gap-2"
      >
        {days.map(({ date, spent }, i) => (
          <div
            key={date}
            title={`${formatDay(date)}: ${formatMoney(spent)}`}
            className="w-7 text-center text-xs text-text-muted"
          >
            <div className="flex h-16 items-end">
              <div
                className={`column min-h-0.5 w-full rounded-sm ${i === days.length - 1 ? "bg-text" : "bg-text/30"}`}
                style={
                  { "--value": `${(spent / max) * 100}%` } as CSSProperties
                }
              />
            </div>
            <span
              className={`mt-1.5 block ${i === days.length - 1 ? "text-text" : ""}`}
            >
              {ui.habits.weekdays[isoWeekday(date) - 1]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
