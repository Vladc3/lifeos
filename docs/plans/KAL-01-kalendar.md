# Plán: Kalendář na Dnes (KAL-01, verze 1.4.0)

Směr schválil vlastník 2026-12-23 v pořadí verzí k 2.0.0: jen čtení, přes iCal odkaz, stahuje jen Rust, jde vypnout. Větev `feat/KAL-01-kalendar`, staví na 1.3.0.

## Co uvidíš

- **Dnes:** karta „Dnes v kalendáři“ s časem a názvem událostí. Bez kalendáře se karta neukáže.
- **Deník:** události vybraného dne vedle úkolů a návyků, v rozsahu, který drží poslední stažený kalendář.
- **Nastavení → Systém:** přidat iCal odkaz (Google, Outlook, iCloud, Bakaláři…), pojmenovat, vypnout, smazat.

## Rozhodnutí

| # | Rozhodnutí | Proč |
| --- | --- | --- |
| K1 | Jen čtení přes iCal odkaz, žádné přihlašování ke Googlu | Funguje se všemi kalendáři a appka nikdy nic nezmění |
| K2 | Odkaz je tajný jako heslo: leží v `calendars.json` mimo databázi, nejde do zálohy a obrazovka ho po uložení celý neukáže | Kdo má odkaz, čte celý kalendář, a zálohy lidé posílají dál |
| K3 | Stahuje jen Rust, jen `https` (`webcal` se převede), nejvýš 5 MB a 20 s, chyby nikdy neobsahují odkaz | CSP okna zůstane zavřené |
| K4 | Bez přidaného kalendáře se appka nikam nepřipojuje. S ním nejvýš jednou za 30 minut a na tlačítko | Výjimka z NFR-02, zapnutá jen rozhodnutím uživatele |
| K5 | Poslední stažený obsah zůstane na disku vedle odkazů | Bez internetu karta ukáže poslední stav a jeho čas |
| K6 | Opakování a časová pásma počítá `ical.js`, výběr dne je čistá funkce v `src/lib/calendar.ts` | Vlastní výpočet opakování by byl hodně kódu a hodně chyb |
| K7 | Check-in události neukazuje | Název schůzky na zamčené obrazovce nemá co dělat |

**Nové závislosti:** `ical.js` 2.2 (Mozilla, MPL-2.0, bez dalších balíčků) a `reqwest` 0.13, který už v appce je přes aktualizace, jen se použije přímo.

## Postup, vždy nejdřív padající test

1. PRD: KAL-01 karta, KAL-02 správa odkazů, úprava NFR-02.
2. `src/lib/calendar.ts`: události dne. Celodenní, přes půlnoc, týdenní opakování, zrušený a přesunutý výskyt, jiné časové pásmo, změna času, poškozený soubor.
3. Rust `calendar.rs`: uložit, smazat, stáhnout. Test proti místnímu serveru: velikost, přesměrování na `http`, chyba bez odkazu v textu.
4. Karta na Dnes, Deník, Nastavení, texty ve 4 jazycích.
5. Ověření v okně, bez sítě i s falešným kalendářem. Kontrola, že záloha odkaz neobsahuje.
6. Demo data, README, screenshot, `docs/learning.md`.
