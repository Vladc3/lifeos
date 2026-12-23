# Life OS 1.3: deník a zpětný pohled na den

Staví na jazycích (1.2.0). Větev `feat/DEN-01-denik`, bez nové závislosti a bez sítě.

## Co uvidíš

- **Dnes:** karta „Jaký byl den?“ s volným textem, náladou a energií 1–5.
- **Deník:** nový modul v menu. Vlevo dny, vpravo vybraný den: zápis, úkoly, návyky a útrata pohromadě.
- **Hledání** ve všech zápisech, bez ohledu na diakritiku.
- **Večerní check-in** připomene chybějící zápis. Klik na něj dál otevře Dnes.

## Postup

1. **PRD:** nové DEN-01 Denní zápis, DEN-02 Pohled na den, DEN-03 Hledání. Upraví se CALC-12 (večerní check-in) a navigace.
2. **Migrace 0011:** tabulka `journal_entries`, jeden zápis na den, text, nálada a energie nepovinné.
3. **Databáze test-first:** uložit, upravit, smazat prázdný zápis, vypsat dny, hledat.
4. **Karta na Dnes:** ukládá se sama po dopsání a při odchodu z pole, rozepsaný text se nesmí ztratit.
5. **Pohled na den:** čte z toho, co už v databázi je, nic se nekopíruje.
6. **Check-in:** text zápisu ani nálada se v notifikaci nikdy neukážou.
7. **Demo data, README, screenshot, `docs/learning.md`.**

## Ověření

- Každý krok: nejdřív padající test, pak kód. Potom všechny testy, lint a clippy.
- Skutečné okno: zápis, zavření uprostřed psaní, minulý den, hledání, 1024 × 680.
- Záloha a obnova zápisy zachová.

## Předpoklady, které můžeš změnit

- Jen čistý text, bez formátování a obrázků.
- Minulé dny jde doplnit i upravit, budoucí ne.
- Databáze není šifrovaná, zápisy přečte každý, kdo se dostane k souboru.
- Spořicí cíle na účtech se posouvají za 2.0 a jejich migrace dostane pozdější číslo.
- Večerní check-in připomíná zápis jen tomu, kdo už má aspoň jeden.
- Texty ve všech 4 jazycích (NFR-09).
