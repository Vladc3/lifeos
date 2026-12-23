import { categoryIcon } from "../lib/categoryIcons";

/** FIN-03: a category's icon in its colour. Decorative, the name stands beside it. */
export function CategoryIcon(props: { icon: string; color?: string }) {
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
      <path d={categoryIcon(props.icon).path} />
    </svg>
  );
}

/** Icon and text on one line. */
export function CategoryLabel(props: {
  category: { icon: string; color: string; name: string } | undefined;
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
