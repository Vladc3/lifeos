# Plán: Aktualizace z aplikace (SYS-04, verze 1.1.0)

**Stav:** kód hotový a vyzkoušený, chybí podpisový klíč vlastníka · zadání vlastníka 2026-12-23, vybral variantu C (kontrola sama, nejvýš jednou denně) · **Větev:** `feat/SYS-04-aktualizace`

| # | Rozhodnutí | Proč |
| --- | --- | --- |
| U1 | Appka se jednou denně zeptá GitHubu na `latest.json`. Instaluje až po kliknutí | Výjimka z NFR-02, schválená vlastníkem. Nic osobního se neposílá |
| U2 | Kontrola jde vypnout v Nastavení → Systém, tam je i tlačítko na ruční kontrolu | Kdo chce offline, má ho dál |
| U3 | Nepovedená automatická kontrola mlčí a zkusí se při dalším startu. Datum se uloží až po úspěšné | Bez internetu appka nesmí otravovat |
| U4 | Před instalací záloha `life-os-before-update-….db` ve složce s daty. Když selže, aktualizace se nespustí | Nová verze může převést databázi a stará ji pak neotevře |
| U5 | Síť používá jen Rust (`src-tauri/src/update.rs`), CSP zůstává zavřené | Okno se dál nikam připojit nemůže |
| U6 | Adresa a veřejný klíč jsou jen v `tauri.release.conf.json`. Vývojová verze updater vůbec nenačte | Vývoj se nikam nepřipojuje a nepřepíše se ostrou verzí |
| U7 | Na Linuxu se sám vymění jen AppImage. Jinde appka novou verzi oznámí a pošle na GitHub | Program ze složky nebo z balíčku si soubor sám měnit nemá |

**Nová závislost:** `tauri-plugin-updater` 2.14 (oficiální, ověřuje podpis staženého souboru). Balíček pro JavaScript není potřeba.

**Vydání:** `release.yml` podepíše instalátory klíčem z GitHub Secrets a přidá `latest.json`. Adresa `releases/latest` koncepty nevidí, aktualizace se proto nabídne až po ručním zveřejnění.

**Důkaz:** testy + skutečná aktualizace AppImage z jedné verze na druhou přes místní server a testovací klíč, i se špatným podpisem.

## Co se vyzkoušelo (AppImage 1.0.8 → 1.0.9, testovací klíč)

- Aktualizace proběhla, appka se restartovala do nové verze a data v databázi i v záloze sedí.
- Cizí podpis i podvržené číslo verze: soubor appky se nezměnil. `requireSignedVersion` proto zapnout i v ostré konfiguraci.
- Bez sítě: automatická kontrola mlčí, ruční ukáže hlášku.
- Druhá kontrola tentýž den na server nejde.

## Zbývá

1. Vlastník vytvoří klíč a vloží ho do GitHub Secrets (`TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`).
2. Do `tauri.release.conf.json` přidat `bundle.createUpdaterArtifacts`, `plugins.updater` s veřejným klíčem, `requireSignedVersion` a adresou `https://github.com/Vladc3/lifeos/releases/latest/download/latest.json`.
3. Vyzkoušet na Windows.
