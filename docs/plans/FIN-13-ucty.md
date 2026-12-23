# Finance 1.1 a 1.2: účty, převody a cíle na účtech

Nejdřív B (verze 1.1.0, větev `feat/FIN-13-ucty`), po jejím sloučení C (1.2.0, `feat/FIN-16-cile-na-uctech`). Bez nové závislosti a bez napojení na banku.

**Stav:** B hotové, C čeká · zadání vlastníka 2026-12-23 („B pak do planu C“).

## B: účty a převody

1. **Dokumenty:** PRD dostane FIN-13 Účty, FIN-14 Převody, FIN-15 Celkové jmění a CALC-13 Zůstatek. Upraví se FIN-01, 02, 05, 09 a 12. Plán půjde do `docs/plans/`.
2. **Migrace 0010:** tabulky `accounts` a `transfers`, sloupec `account_id` u transakcí, opakovaných plateb a vkladů do investic. Staré transakce a platby připadnou účtu Běžný. Staré vklady do investic zůstanou bez účtu.
3. **Výpočty v `src/lib/accounts.ts`, test-first:** zůstatek = počáteční stav + příjmy − výdaje ± převody − vklady do investic, vždy jen do dneška.
4. **Správa účtů v Nastavení → Finance:** přidat, upravit, archivovat. Archivovat jde jen účet s nulou a bez aktivní platby.
5. **Oprava zůstatku:** napíšeš, kolik na účtu je, a app posune počáteční stav. Transakce se nemění.
6. **Zápis (Ctrl+N):** výdaj, příjem nebo převod. Účet je předvyplněný naposledy použitý, výdaj jde dál zapsat jen částkou a Enterem.
7. **Obrazovka Finance:** celkem peněz, karty účtů (klik filtruje), rozpočet, graf jen s výdaji, transakce po dnech s hledáním v poznámce.
8. **Celkové jmění** = účty + investice. Investice se dál spravují na Cílech.
9. **Dokončení:** demo data, screenshoty, README, `docs/learning.md`.

Převod není výdaj ani příjem, takže rozpočet, „Dnes můžeš utratit“ a Den bez utrácení vyjdou stejně jako teď. Ohlídá to test se stejnými daty před migrací a po ní.

## C: spořicí cíle na účtech

10. **Migrace 0011:** cíl může mít svůj účet a vklad svůj převod. Cíl bez účtu funguje jako dřív.
11. **Vklad do cíle** vytvoří převod z vybraného účtu na účet cíle. Smazání vkladu smaže i převod, obojí najednou.
12. **Víc cílů na jednom účtu:** karta účtu ukáže, kolik je odloženo na cíle a kolik je volné. Když na účtu chybí peníze na cíle, app upozorní.
13. **Útrata z cíle:** výdaj jde označit „z cíle“. Sníží naspořenou částku a nepočítá se do denního limitu, protože peníze se odečetly už při vkladu. Tady se mění CALC-07 a CALC-08.
14. **Staré vklady** zůstanou bez převodu, zůstatky zpětně nezmění.

## Ověření v obou částech

- Každý výpočet a migrace: nejdřív padající test, pak kód. Celé `npm test`, lint, cargo testy a clippy.
- Migrace na kopii tvojí reálné databáze: sedí počty, součty i denní limit. Originál zůstane beze změny.
- Skutečné okno: zápis, převod, oprava zůstatku, archivace, 1024 × 680. Nakonec PR, sloučíš ho ty.

## Předpoklady, které můžeš změnit

- Účty na začátek: Běžný, Hotovost, Spořicí. Zůstatky doplníš při prvním otevření Financí.
- Účet smí jít do minusu, app to jen ukáže červeně.
- Výdaj ze Spořicího účtu bez označení „z cíle“ se do rozpočtu počítá normálně.

## Co se při B upřesnilo

- Archivovat nejde ani účet s nulou, na kterém čeká transakce s pozdějším datem. Peníze by později zmizely ze součtu.
- Vklad do investice má navíc volbu „Odjinud“ a v seznamu transakcí je vidět, aby zůstatek účtu dával smysl.
- Tabulky `transactions` a `recurring` hlídá trigger, bez účtu dostanou první aktivní. SQLite neumí přidat povinný cizí klíč do plné tabulky.

**Důkaz B:** starý a nový build nad stejnými demo daty ukázaly na Dnes, Cílech, Review i v rozpočtu stejná čísla. Kopie reálné DB se převedla do verze 10 bez chyby, originál zůstal beze změny.
