import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState, type FormEvent } from "react";
import { deleteSetting, getSetting, setSetting } from "../../db/settings";
import type { Db } from "../../db/types";
import { cs } from "../../i18n/cs";
import { checkNewPin } from "../../lib/system";
import { dialogClass, useModalDialog } from "../useModalDialog";

const t = cs.pin;
type Mode = "set" | "change" | "remove";

/** NFR-06: set, change or remove the PIN. The latter two need the current one. */
export function PinSettings({ db }: { db: Db }) {
  const [hash, setHash] = useState<string | null | undefined>(undefined);
  const [mode, setMode] = useState<Mode | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getSetting(db, "pin_hash").then(
      (value) => current && setHash(value),
      () => current && setNotice(cs.loadError),
    );
    return () => {
      current = false;
    };
  }, [db]);

  const open = (next: Mode) => {
    setNotice(null);
    setMode(next);
  };

  return (
    <section aria-labelledby="pin-heading" className="panel space-y-3">
      <h2 id="pin-heading" className="label">
        {t.heading}
      </h2>
      {hash !== undefined && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="mr-3">{hash ? t.on : t.off}</span>
          {(hash ? (["change", "remove"] as const) : (["set"] as const)).map(
            (m) => (
              <button
                key={m}
                type="button"
                className="btn"
                onClick={() => open(m)}
              >
                {t[m]}
              </button>
            ),
          )}
        </div>
      )}
      <p className="text-sm text-text-muted">{t.hint}</p>
      {notice && <p role="status">{notice}</p>}
      {mode && (
        <PinDialog
          db={db}
          mode={mode}
          hash={hash ?? null}
          onClose={() => setMode(null)}
          onSaved={(next) => {
            setHash(next);
            setMode(null);
            setNotice(t.saved);
          }}
        />
      )}
    </section>
  );
}

function PinDialog(props: {
  db: Db;
  mode: Mode;
  hash: string | null;
  onClose: () => void;
  onSaved: (hash: string | null) => void;
}) {
  const { db, mode, hash } = props;
  const { ref, onCancel } = useModalDialog(props.onClose);
  const [values, setValues] = useState({ current: "", new: "", repeat: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fields = (["current", "new", "repeat"] as const).filter((field) =>
    field === "current" ? mode !== "set" : mode !== "remove",
  );

  async function save(): Promise<string | undefined> {
    if (mode !== "remove") {
      const wrong = checkNewPin(values.new, values.repeat);
      if (wrong) return t.errors[wrong];
    }
    if (
      hash &&
      !(await invoke<boolean>("verify_pin", { pin: values.current, hash }))
    )
      return t.errors.wrong;
    if (mode === "remove") {
      await deleteSetting(db, "pin_hash");
      props.onSaved(null);
    } else {
      const next = await invoke<string>("hash_pin", { pin: values.new });
      await setSetting(db, "pin_hash", next);
      props.onSaved(next);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError((await save().catch(() => cs.saveError)) ?? null);
    setBusy(false);
  }

  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      aria-labelledby="pin-title"
      className={dialogClass}
    >
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <h2 id="pin-title" className="text-xl font-semibold">
          {t[mode]}
        </h2>
        {fields.map((field, i) => (
          <label key={field} className="block">
            <span className="label">{t[field]}</span>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              data-autofocus={i === 0 ? true : undefined}
              value={values[field]}
              onChange={(e) =>
                setValues((v) => ({ ...v, [field]: e.target.value }))
              }
              className="field"
            />
          </label>
        ))}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={props.onClose} className="btn">
            {cs.transactionDialog.cancel}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {mode === "remove" ? t.remove : cs.transactionDialog.save}
          </button>
        </div>
      </form>
    </dialog>
  );
}
