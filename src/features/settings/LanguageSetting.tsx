import { useState } from "react";
import { applyLanguage } from "../../db/locale";
import { setSetting } from "../../db/settings";
import type { Db } from "../../db/types";
import {
  CURRENCIES,
  LANGUAGES,
  locale,
  ui,
  type Currency,
  type Language,
} from "../../i18n";

const t = ui.language;
const NAMES: Record<Language, string> = {
  en: "English",
  cs: "Čeština",
  sk: "Slovenčina",
  pl: "Polski",
};
const SIGNS: Record<Currency, string> = {
  EUR: "EUR (€)",
  CZK: "CZK (Kč)",
  PLN: "PLN (zł)",
};

/** NFR-09. A new choice reloads the window: main.tsx sets it before the screens. */
export function LanguageSetting(props: {
  db: Db;
  /** In the wizard the default categories and accounts change language too. */
  renameDefaults?: boolean;
}) {
  const { db } = props;
  const [failed, setFailed] = useState(false);

  function save(change: Promise<void>) {
    setFailed(false);
    change.then(
      () => {
        // After the reload back here, not to the start screen (App.tsx).
        if (!props.renameDefaults) sessionStorage.setItem("back", "settings");
        window.location.reload();
      },
      () => setFailed(true),
    );
  }

  return (
    <section className="panel space-y-3">
      <h2 className="label">{t.heading}</h2>
      <div className="flex flex-wrap gap-3">
        <label className="w-48">
          <span className="label">{t.language}</span>
          <select
            className="field"
            value={locale.language}
            onChange={(e) => {
              const language = e.target.value as Language;
              save(
                props.renameDefaults
                  ? applyLanguage(db, language)
                  : setSetting(db, "language", language),
              );
            }}
          >
            {LANGUAGES.map((id) => (
              <option key={id} value={id} lang={id}>
                {NAMES[id]}
              </option>
            ))}
          </select>
        </label>
        <label className="w-48">
          <span className="label">{t.currency}</span>
          <select
            className="field"
            value={locale.currency}
            onChange={(e) => save(setSetting(db, "currency", e.target.value))}
          >
            {CURRENCIES.map((id) => (
              <option key={id} value={id}>
                {SIGNS[id]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!props.renameDefaults && (
        <p className="text-sm text-text-muted">{t.hint}</p>
      )}
      {failed && (
        <p role="alert" className="text-danger">
          {t.error}
        </p>
      )}
    </section>
  );
}
