# Plán: Fáze 6 – Dokončení (1.0.0)

**Stav:** implementováno T1–T7 (2026-12-23), revize kódu zapracovaná · čeká na sloučení a tag `v1.0.0` · zadání vlastníka 2026-12-23 („finish this app, make it done“), otevřené otázky rozhodnuté níže výchozí volbou (vlastník může změnit)

**Zdroj:** `docs/PRD.md` v0.9, kap. 4 (HAB-08, REV-01 až REV-03), 6 (CALC-04, CALC-12), 7, 8, 9 (NFR-05, NFR-06), 12 (Q6) · **Větev:** `feat/phase6-dokonceni` (vychází z `feat/phase5-dnes`)

## Rozhodnutí

| # | Rozhodnutí | Proč |
| --- | --- | --- |
| G1 | „X× týdně“ nemá naplánované dny, do CALC-04 proto vstupuje po týdnech: plán = cíl týdne, splněno = min(úspěchy, cíl). Týden patří do období, ve kterém končí. Běžící nebo neúplný týden se počítá, jen když je splněný | PRD to neříká. Jinak by týdenní návyk měsíc buď zkreslil, nebo zmizel |
| G2 | Statistiky i review počítají všechny návyky, které v období měly co plnit, i později archivované | Archivace nesmí zpětně vylepšit minulost |
| G3 | Review se ukládá samo (při opuštění pole, týdne i obrazovky). Prázdné review = žádný záznam | Rozepsaný text se nesmí ztratit (poučení z fáze 5) |
| G4 | Výzva k review jen v neděli: karta na Dnes a věta ve večerním check-inu | REV-01, CALC-12 |
| G5 | Q6: záloha je jeden příkaz `VACUUM INTO`, transakci nepotřebuje. Do zvolené složky, název s datem a časem, nikdy nic nepřepíše | NFR-05 |
| G6 | Obnova: soubor se zkopíruje vedle DB jako kandidát, zkontroluje se (`integrity_check`, `foreign_key_check`, migrace musí být známé a se stejným otiskem), pak se app restartuje a vymění soubory **před** otevřením DB. Původní DB zůstane jako `life-os.db.before-restore-<čas>` | Výměna pod otevřeným poolem by DB poškodila |
| G7 | Obnova nemění PIN: zůstane ten současný | Starý zapomenutý PIN ze zálohy by uživatele zamkl |
| G8 | PIN: 4–12 číslic, Argon2id v Rustu, v settings jen hash. Změna a vypnutí chtějí současný PIN. Zamčená app neposílá v check-inu žádné údaje, jen výzvu k odemčení | NFR-06 |
| G9 | Kategorie s aktivní opakovanou platbou nebo limitovým cílem nejde archivovat | Nález revize z fáze 5: platby chodily do skryté kategorie |
| G10 | CSP v `tauri.conf.json` povolí jen vlastní soubory a IPC | NFR-02 vynucené, ne jen slíbené |
| G11 | Release: tag `v*` → GitHub Actions postaví Windows (NSIS) a Linux (AppImage, deb) a založí **koncept** vydání | PRD kap. 9; vydá vlastník |

**Nové závislosti:** `tauri-plugin-dialog` 2.9.0 (výběr složky a souboru, bez něj by se cesta psala ručně), `argon2` 0.6.0 (NFR-06 ho jmenuje).

## Řezy

| # | Obsah | Důkaz |
| --- | --- | --- |
| T1 | G9 archivace kategorie | test |
| T2 | 0009 `weekly_reviews`, REV-01 až REV-03, CALC-12 v neděli | testy, UI |
| T3 | HAB-08 statistiky | testy, UI |
| T4 | NFR-05 záloha a obnova | testy TS + Rust, skutečná app |
| T5 | NFR-06 PIN | testy Rust, skutečná app |
| T6 | G10, G11, detaily UI | skutečná app, lokální release build |
| T7 | PRD v1.0, README, screenshoty, learning, verze 1.0.0 | – |

## Odchylky a poznámky z implementace

| Řez | Poznámka |
| --- | --- |
| T2, T3 | Demo data mají i review. Matice se v úzkém okně posune na dnešek |
| T4 | `tauri-plugin-dialog` 2.8.4 místo 2.9.0: novější by povýšil celé Tauri. `sqlx` je přímá závislost ve stejné verzi, jakou už má plugin-sql |
| Revize | 7 nálezů, všechny opravené: dvě obnovy téže zálohy na Windows, zbytek `-journal`, tichá neúspěšná obnova, ztracený text review po chybě zápisu, záloha jen pro čtení, chybějící opakovaná platba v review, obnova při poškozené DB. Navíc: obnovená DB si drží režim WAL |
| Ověření | Skutečná app v headless Sway (vlastní HOME, D-Bus), řízená přes inspektor WebKitu: PIN, export a obnova přes systémový dialog s restartem, obnova z chybové obrazovky, notifikace a klik na ni, autostart, blokovaná síť. **Windows neověřeno**, ani `release.yml`: poběží až po pushnutí tagu |
