import { ui } from "../i18n";
import { categoryIcon, type CategoryIconShape } from "../lib/categoryIcons";

/** FIN-03: a category's icon in its colour. Decorative, the name stands beside it. */
export function CategoryIcon(props: {
  icon: string;
  color?: string;
  fallback?: string; // for an emoji without a drawing
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="size-5 shrink-0"
      fill="none"
      stroke={props.color ?? "currentColor"}
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={categoryIcon(props.icon, props.fallback).path} />
    </svg>
  );
}

type Named = { icon: string; name: string };

/** HAB-01: truncates in a narrow place, the icon stays. */
export function HabitLabel({ habit }: { habit: Named }) {
  return <Label {...habit} fallback="✅" />;
}

/** FIN-06 */
export function GoalLabel({ goal }: { goal: Named }) {
  return <Label {...goal} fallback="🎯" />;
}

/** FIN-12 */
export function InvestmentLabel({ investment }: { investment: Named }) {
  return <Label {...investment} fallback="📈" />;
}

function Label(props: Named & { fallback: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <CategoryIcon icon={props.icon} fallback={props.fallback} />
      <span className="min-w-0 truncate">{props.name}</span>
    </span>
  );
}

/** Icon and text on one line. */
export function CategoryLabel(props: {
  category: { icon: string; color?: string; name: string } | undefined;
  text?: string; // instead of the category's name
}) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      {props.category && (
        <CategoryIcon icon={props.category.icon} color={props.category.color} />
      )}
      <span className="min-w-0">{props.text ?? props.category?.name}</span>
    </span>
  );
}

/** Radio buttons that look like icons. */
export function IconPicker(props: {
  icons: CategoryIconShape[];
  value: string;
  color?: string;
  fallback?: string;
  onChange: (icon: string) => void;
}) {
  return (
    <fieldset>
      <legend className="label mb-1">{ui.settings.icon}</legend>
      <div className="grid grid-cols-8 gap-1.5">
        {props.icons.map((icon) => (
          <label key={icon.id} title={ui.icons[icon.id]}>
            <input
              type="radio"
              name="icon"
              checked={categoryIcon(props.value, props.fallback).id === icon.id}
              onChange={() => props.onChange(icon.id)}
              aria-label={ui.icons[icon.id]}
              className="peer sr-only"
            />
            <span className="flex h-10 items-center justify-center rounded-md border border-transparent hover:bg-border peer-checked:border-text peer-checked:bg-border peer-focus-visible:outline-2 peer-focus-visible:outline-text">
              <CategoryIcon icon={icon.id} color={props.color} />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
