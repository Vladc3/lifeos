# NFR-09 Jazyky a měny (1.2.0)

Stav: hotovo, schváleno 2026-12-23. Větev `feat/NFR-09-jazyky`, navazuje na `feat/FIN-13-ucty`.

## Rozhodnutí

| ID | Rozhodnutí | Proč |
| --- | --- | --- |
| J1 | Angličtina a EUR jsou základ, k tomu cs, sk, pl a CZK, PLN | Marketing je anglicky |
| J2 | Žádná knihovna. Slovník je funkce `(měna) => texty`, typ určuje `en.ts` | Chybějící text neprojde přes `tsc` |
| J3 | Jazyk se nastaví dřív, než se načte `App` (`src/main.tsx`), změna okno znovu načte | Komponenty čtou texty do konstant, nemusí se přepisovat |
| J4 | Jazyk i měna jsou v tabulce `settings`, bez migrace | Jdou se zálohou, schéma se nemění |
| J5 | DB použitá před 1.2 zůstane česky v CZK | Reálná data se nesmí změnit |
| J6 | Výchozí kategorie a účty se přejmenují jen při prvním spuštění a v průvodci | Potom už patří uživateli |
| J7 | V angličtině je `1,234` tisíc, jinde dál neplatná částka | Anglicky se tak tisíce píšou |
| J8 | Instalátor volí jazyk podle systému, bez okna s výběrem | Okno by Tauri ukázalo i při každé automatické aktualizaci |
| J9 | Texty instalátoru pro cs, sk a pl jsou v `src-tauri/installer/` | Tauri CLI 2.12 je nemá |

## Ověření

- `src/i18n/i18n.test.ts`: stejné texty ve všech jazycích, žádná ztracená hodnota, množná čísla, částky a data.
- `src/db/locale.test.ts`: první start, stará DB, přejmenování.
- `src/installer.test.ts`: stejné klíče jako v nainstalovaném Tauri CLI.
- Skutečné okno: všechny obrazovky ve 4 jazycích na 1024 × 680, průvodce, přepnutí v Nastavení, menu v liště.

## Zbývá ručně

- Slovenštinu a polštinu projde rodilý mluvčí.
- Instalátor na Windows v češtině, slovenštině a polštině.
