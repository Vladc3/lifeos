import { invoke } from "@tauri-apps/api/core";
import { useState, type FormEvent } from "react";
import { cs } from "../../i18n/cs";

const t = cs.pin;

/** NFR-06: a screen lock on start. The PIN is checked in Rust (Argon2id). */
export function LockScreen(props: { hash: string; onUnlock: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (await invoke<boolean>("verify_pin", { pin, hash: props.hash })) {
        props.onUnlock();
        return;
      }
      setError(t.errors.wrong);
      setPin("");
    } catch {
      setError(cs.loadError);
    }
    setBusy(false);
  }

  return (
    <main className="grid h-screen place-items-center p-8">
      <form
        onSubmit={(e) => void submit(e)}
        className="panel w-80 space-y-4 p-8"
      >
        <h1 className="text-2xl font-semibold">{t.lockedTitle}</h1>
        <label className="block">
          <span className="label">{t.enter}</span>
          {/* readOnly while checking: disabled would lose the focus */}
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            readOnly={busy}
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="field text-center text-2xl tracking-widest"
          />
        </label>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="btn btn-primary w-full"
          disabled={busy || pin === ""}
        >
          {t.unlock}
        </button>
      </form>
    </main>
  );
}
