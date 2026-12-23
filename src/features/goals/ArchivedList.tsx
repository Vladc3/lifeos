import type { Archived } from "../../db/remove";
import { ui } from "../../i18n";
import { CategoryIcon } from "../CategoryIcon";
import { DeleteButton } from "../DeleteButton";

/** Archived goals or investments: bring one back or delete it (SYS-05). */
export function ArchivedList(props: {
  title: string;
  fallback: string; // icon, see CategoryIcon
  items: Archived[];
  warning: string;
  onRestore: (id: number) => void;
  onDelete: (id: number) => Promise<void>;
}) {
  if (props.items.length === 0) return null;
  return (
    <div>
      <h3 className="label mb-1">{props.title}</h3>
      <ul className="list">
        {props.items.map((item) => (
          <li key={item.id} className="row flex items-center gap-3 px-5 py-3">
            <CategoryIcon icon={item.icon} fallback={props.fallback} />
            <span className="min-w-0 flex-1 truncate">{item.name}</span>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => props.onRestore(item.id)}
            >
              {ui.remove.restore}
            </button>
            <DeleteButton
              name={item.name}
              warning={props.warning}
              onDelete={() => props.onDelete(item.id)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
