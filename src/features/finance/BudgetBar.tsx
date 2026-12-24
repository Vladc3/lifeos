import type { CSSProperties } from "react";
import type { Category } from "../../db/categories";
import { ui } from "../../i18n";
import { budgetLevel } from "../../lib/budget";
import { formatMoney } from "../../lib/money";
import { CategoryLabel } from "../CategoryIcon";

const t = ui.finance;

const levelClass = {
  ok: "bg-success",
  warning: "bg-warning",
  over: "bg-danger",
} as const;

/** FIN-04 bar: green up to 80 %, orange up to 100 %, red over. */
export function BudgetBar(props: {
  label: string;
  category?: Category; // draws its icon before the label
  spent: number;
  limit: number;
}) {
  const level = budgetLevel(props.spent, props.limit) ?? "ok";
  const text =
    props.spent < 0
      ? t.moreBack(formatMoney(-props.spent)) // FIN-19
      : t.spentOf(formatMoney(props.spent), formatMoney(props.limit));
  const width = Math.max(0, Math.min(100, (props.spent / props.limit) * 100));
  return (
    <div>
      <div className="flex justify-between gap-4 text-sm">
        <CategoryLabel category={props.category} text={props.label} />
        <span className="text-text-muted">{text}</span>
      </div>
      <div
        role="img"
        aria-label={`${props.label}: ${text}`}
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-border"
      >
        <div
          className={`bar h-full rounded-full ${levelClass[level]}`}
          style={{ "--value": `${width}%` } as CSSProperties}
        />
      </div>
    </div>
  );
}
