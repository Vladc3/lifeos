import { useState } from "react";
import { createPortal } from "react-dom";
import { ui } from "../i18n";
import { dialogClass, useModalDialog } from "./useModalDialog";

const t = ui.remove;

interface Props {
  name: string;
  title?: string; // instead of "Delete <name>?"
  warning: string; // what goes with it
  /** Resolves to a text when it cannot be deleted: the reason. */
  onDelete: () => Promise<unknown>;
}

/** SYS-05: a deletion for good says what goes with it and asks first. */
export function DeleteButton(
  props: Props & { className?: string; icon?: string },
) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={props.className ?? "btn btn-ghost"}
        aria-label={props.icon && `${t.button}: ${props.name}`}
        onClick={() => setOpen(true)}
      >
        {props.icon ?? t.button}
      </button>
      {/* Out of the faded row, but inside .ambient: the glass takes its colours there. */}
      {open &&
        createPortal(
          <DeleteDialog {...props} onClose={() => setOpen(false)} />,
          document.querySelector(".ambient") ?? document.body,
        )}
    </>
  );
}

function DeleteDialog(props: Props & { onClose: () => void }) {
  const { ref, onCancel } = useModalDialog(props.onClose);
  const [refused, setRefused] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      const reason = await props.onDelete();
      if (typeof reason !== "string") return props.onClose();
      setRefused(reason);
    } catch {
      setRefused(ui.saveError);
    }
    setBusy(false);
  }

  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      aria-labelledby="delete-title"
      aria-describedby="delete-text"
      className={dialogClass}
    >
      <div className="space-y-4">
        <h2 id="delete-title" className="text-xl font-semibold break-words">
          {props.title ?? t.title(props.name)}
        </h2>
        <p id="delete-text" role={refused ? "alert" : undefined}>
          {refused ?? props.warning}
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            data-autofocus
            className="btn"
            onClick={props.onClose}
          >
            {t.cancel}
          </button>
          {!refused && (
            <button
              type="button"
              disabled={busy}
              className="btn border-danger text-danger"
              onClick={() => void confirm()}
            >
              {t.confirm}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
