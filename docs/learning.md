# Co jsem se naučil

Zápisky po každé fázi. Krátce: co, proč, kde v kódu.

## Drobnosti (1.8.1)

1. **Připomenutí se ptá „co přibylo od minula“.** `dueEvents` v `src/lib/reminders.ts` porovná poslední kontrolu s teď. Proto po uspání počítače přijde i zmeškané připomenutí a žádné nepřijde dvakrát.
2. **Vrátit zpátky = zapamatovat si řádek před změnou.** `undoableEvent` v `src/db/undo.ts` nemusí vědět, jestli šlo o přesun, rozdělení řady nebo smazání. Vrátí původní řádek a smaže, co změna vytvořila.
3. **Záloha dostane jméno, až když je celá.** Píše se do souboru `.part` a přejmenuje se na konci (`finish` v `src-tauri/src/autobackup.rs`). Přerušená kopie se tak nikdy netváří jako záloha.

**Co našel test:** databáze číslo smazaného úkolu použije znovu. První verze vrácení by proto přepsala jiný, nový úkol.

**Co našlo okno a testy ne:** okénko s aktualizací bylo přes celou výšku, protože zdědilo `top: 0`. Vzhled se musí vidět.

## Kalendář (1.8.0)

1. **Pravidlo ulož, dny dopočítej.** Událost „každé úterý“ je jeden řádek v databázi. Jestli na nějaký den připadá, odpoví `occursOn` v `src/lib/planner.ts`. Vyjmuté dny jsou ve stejném řádku, takže přesun celé řady je jeden zápis a nemůže se povést napůl.
2. **Jedna funkce pro všechny pohledy.** Měsíc, týden, panel dne, Dnes i Deník se ptají `dayItems` (`src/lib/planner.ts`), a proto nemohou ukázat každý něco jiného.
3. **Tažení bez knihovny.** Tauri si na Windows bere obyčejné přetahování pro soubory. `useDrag` v `src/features/planner/PlannerScreen.tsx` proto sleduje ukazatel samo a den pod ním najde přes `elementFromPoint`.

**Co našlo zkoušení a testy ne:** oba simulovaní uživatelé narazili na noční směnu a na to, že úprava celé řady přepsala minulost. Testy hlídaly pravidla, která jsem si vymyslel, ne otázku, jestli stačí. `splitSeries` v `src/lib/planner.ts` teď řadu od vybraného dne rozdělí na dvě.

**Co se zadrhlo:** PR #15 a #16 mířily do větví jiných PR, takže se po sloučení nedostaly do `main`. Příště každý PR rovnou proti `main`.

## Nové jméno, nastavení a vratky (1.7.0)

1. **Jméno je na Windows i totožnost.** Instalátor pozná starou appku podle jména, takže po přejmenování by vedle sebe běžely dvě nad stejnými daty. `src-tauri/installer/rename.nsh` starou nejdřív odinstaluje a převezme zástupce i spouštění po přihlášení. Složka dat se řídí identifikátorem, a ten zůstal.
2. **Znaménko patří do jednoho sloupce.** Vratka má kladnou částku a značku `refund`, databáze z toho sama dopočítá `spent`. Součty pak jen sčítají `spent` a žádný dotaz nemusí na vratky myslet (`src-tauri/migrations/0017_refund.sql`).
3. **Co nejde vyzkoušet doma, vyzkouší CI.** Windows tu nemám, a tak `.github/workflows/upgrade-windows.yml` nainstaluje na čistý počítač verzi 1.4.0, aktualizuje ji a zkontroluje 11 věcí.

**Co se zadrhlo:** jedna kontrola v tom testu by prošla vždycky, protože PowerShell bral `[bool](…)` jako text. A po rozdělení nastavení vedl odkaz z Financí na špatnou záložku, což testy neviděly. Když se něco přestěhuje, projít všechny odkazy, které tam vedou.

## Týdenní součet a výplata (1.6.0)

1. **Rozšiř pravidlo na jednom místě.** Série, procenta i Dnes se ptají na týden stejných funkcí. Stačilo naučit je sčítat čísla: `weekGoal`, `dayAmount` a `weekResults` v `src/lib/habits.ts`.
2. **Ulož, co se stalo, a hodnocení dopočítej.** Den má uložené kilometry, a proto jde cíl změnit a staré běhy se započítají samy.
3. **Automatika má přiznat, že hádá.** Výplata se připíše podle plánu, ale appka se zeptá, jestli sedí (`payToCheck` v `src/db/moneyToday.ts`).

**Co se zadrhlo:** testy prošly, ale v okně Dnes ukazovalo 25 km a Týden 14,75 km. Dvě místa sčítala jiné dny. Když totéž číslo ukazují dvě obrazovky, porovnat je vedle sebe.

## Peníze do výplaty (1.5.0)

1. **Číslo musí odpovědět na otázku, kterou si člověk klade.** „Rozpočet děleno dny“ se počítal správně, ale sliboval víc, než bylo na účtu. Nový výpočet jde od zůstatků k výplatě: `src/lib/untilPayday.ts` počítá, `src/db/moneyToday.ts` sbírá vstupy.
2. **Test nesmí být hodnější než skutečnost.** Úkoly nešly odškrtnout ve všech vydaných verzích, a testy to neviděly: testovací databáze převáděla `true` na 1, ta skutečná uloží text. Opravené je obojí (`src/db/testDb.ts`).
3. **Funkce, kterou nikdo nenajde, neexistuje.** Zápis přesného čísla u návyku v appce byl, jen za pravým klikem. Teď je to normální klik (`src/features/habits/ValueDialog.tsx`).

**Co se zadrhlo:** simulovaní uživatelé měli přijít před verzí 1.0, ne po 1.4. Příště projde nová věc naslepo aspoň jedním člověkem, než se vydá.

## Mazání a úvod (1.4.0)

1. **Úklid podřízených řádků patří do databáze.** Trigger smaže s návykem i jeho dny v jednom příkazu, takže pád uprostřed nenechá půlku (`src-tauri/migrations/0012_delete.sql`). Appka má pak jen jeden `DELETE` (`src/db/remove.ts`).
2. **Mazání má říct, co zmizí, a kdy to nejde.** Platba a účet s historií smazat nejdou, protože by se změnila minulost. Podmínka je přímo v SQL (`deleteRecurring` v `src/db/remove.ts`), okno jen ukáže důvod (`src/features/DeleteButton.tsx`).
3. **Vysvětlení dej tam, kde ho člověk potřebuje.** Místo dlouhé prohlídky se každá obrazovka představí při prvním otevření (`src/features/ScreenIntro.tsx`).

**Co zdrželo:** okno mazání bylo průhledné, protože vzniklo mimo prvek, který nastavuje barvy skla. Všech 870 testů prošlo, chybu ukázal až snímek okna. Nové okno proto vždy i vyfotit.

## Kalendář (KAL-01, 1.4.0)

1. **Připoj se k tomu, co lidé už mají.** Google i Apple umí dát kalendář jako iCal adresu. Stačí ji přečíst: žádné přihlašování, žádný další kalendář a appka v něm nemůže nic pokazit.
2. **Tajemství drž na jednom místě.** Adresa funguje jako heslo. Zná ji jen Rust (`src-tauri/src/calendar.rs`, `Listed` ji nemá), leží mimo databázi, a proto se nedostane ani do zálohy.
3. **Dlouhou řadu nepočítej od začátku.** Denní událost z roku 2016 má tisíce výskytů a sto takových trvalo 4 sekundy. `skipAhead` v `src/lib/calendar.ts` začne těsně před hledaným dnem, posunutý o celé týdny, aby seděl rytmus.

**Co zdrželo:** kontrola „adresa není v záloze“ poprvé vypsala prázdno místo nuly a vypadala jako splněná. Když hledáš, že něco chybí, hledej zároveň něco, co tam být musí.

## Deník (DEN-01, 1.3.0)

1. **Data nekopíruj, čti je znovu.** Pohled na den nemá vlastní tabulku. Úkoly, návyky a útratu skládá z toho, co už je uložené (`src/features/journal/DayOverview.tsx`), takže se nemá co rozejít.
2. **Zápisy do databáze musí jít po sobě.** Plugin používá víc spojení najednou a dvě rychlá uložení by se mohla předběhnout. `src/features/journal/queue.ts` je řadí za sebe a další obrazovka si přečte až to, co ta předchozí uložila.
3. **Klíč komponenty řeší přepnutí dne.** `key={date}` v `JournalScreen.tsx` znamená, že jiný den je jiný editor. Ten starý při odchodu uloží poslední slova ke správnému datu.

**Co zdrželo:** test pro archivovaný návyk počítal s vlastním pravidlem. Archivace ale už zakládá pauzu (`src/db/habits.ts`, `archiveHabit`), takže žádné další pravidlo nebylo potřeba. Než napíšeš test, podívej se, jak stav vzniká.

## Jazyky a měny (NFR-09, 1.2.0)

1. **Správné pořadí ušetří přepisování.** Jazyk se nastaví dřív, než se načte zbytek appky (`src/main.tsx`, `start`). Komponenty si dál čtou texty do konstant a změnil se v nich skoro jen import.
2. **Ať chyby hlídá typ.** `Texts` je odvozený z anglického slovníku (`src/i18n/en.ts`). Chybějící nebo přebývající text v jiném jazyce neprojde přes `tsc`, test navíc hlídá ztracené hodnoty a zapomenutou češtinu.
3. **Stará data mají přednost.** Prázdná databáze se řídí systémem, použitá zůstane česky v korunách (`src/db/locale.ts`, `loadLocale`).

**Co zdrželo:** polský systém v testu dostal angličtinu. Chyba nebyla v appce, ale v testu: virtuální obrazovka zahodila proměnnou s jazyky. Než opravíš kód, ověř, že test opravdu nastavil, co měl.

## Fáze 1 – Kostra (0.1.0)

1. **Test, který nejdřív selže, dokazuje, že něco hlídá.** Zámek migrací (`src/db/migrations.lock.test.ts`) jsem nejdřív pustil bez zámku (červeně), pak se zámkem (zeleně) a pak schválně upravil migraci (zase červeně). Teprve tím je jisté, že test opravdu chrání pravidlo „migraci nikdy neupravuj“.
2. **Konfigurace může chránit data líp než podmínky v kódu.** Vývojová a reálná verze mají jiný identifier (`src-tauri/tauri.conf.json` vs. `tauri.release.conf.json`), takže mají jinou složku s daty, jiný záznam v autostartu a jinou „jednu instanci“. Žádné `if (dev)` v kódu, nejde to omylem obejít.
3. **Ověřuj na stroji, ne v hlavě.** `node:sqlite` neumí `$1` jako pole (zjištěno spikem), Ctrl+1 na české klávesnici posílá `+` (proto `event.code` v `src/lib/shortcuts.ts`), Hyprland 0.56 má nový zápis `hyprctl dispatch` v Lua. Každá z těch věcí by jinak byla chyba, kterou by testy nenašly.

## Fáze 2 – Finance základ (0.2.0)

1. **Test musí selhat ze správného důvodu.** Testy schématu „DB odmítne částku 0“ nejdřív prošly, ale jen proto, že tabulka ještě neexistovala (chyba „no such table“). Teprve `toThrow(/constraint failed/)` je přinutil selhat kvůli pravidlu (`src/db/finance.schema.test.ts`). Stejně tak schválně zanesená chyba (výpočet přes float) ukázala, že testy částek opravdu hlídají `0,29` (`src/lib/money.test.ts`).
2. **Testy a app můžou běžet na jiné verzi stejné knihovny.** App používá SQLite 3.46 (zabalený v sqlx), testy 3.53 (Node). Zjištěno v `Cargo.lock`, proto se migrace ověřily i spuštěním app. A pozor na `NULL` v SQL: `CHECK (date(date) = date)` by pustil „26.10.2026“, protože `date()` vrátí NULL a CHECK NULL propustí. Proto `IS` (`src-tauri/migrations/0002_finance.sql`).
3. **Událost se může ztratit, uložený stav ne.** Kliknutí na „Nový výdaj“ hned po startu by poslalo událost dřív, než ji JS poslouchá. Rust si proto kliknutí uloží a frontend si ho vyzvedne (`src-tauri/src/lib.rs`, `NewExpenseRequested`; `src/App.tsx`). Ověřeno kliknutím přes D-Bus 4,5 s po startu.

## Účty a převody (1.1.0)

1. **„Nevím“ není nula.** Účet, u kterého jsi ještě nenapsal zůstatek, má `NULL` a app ho do součtu nepočítá (`src/lib/accounts.ts`, `accountBalance` a `moneyTotals`). S nulou by app tvrdila, že jsi v minusu o všechno, co jsi kdy utratil.
2. **Zůstatek se neukládá, počítá se.** Uložený je jen počáteční stav a pohyby (`src/db/accounts.ts`, `listAccounts`). Smazaná transakce se tak promítne sama a nemá se co rozejít. Oprava zůstatku jen posune počáteční stav (`openingFor`).
3. **Převod do výdajů nepatří, proto má vlastní tabulku.** Rozpočet, denní limit i Den bez utrácení čtou jen `transactions` (`src-tauri/migrations/0010_accounts.sql`), takže se nemusely měnit. Doložilo to srovnání starého a nového buildu nad stejnými daty.

**Co zdrželo:** test obnovy zálohy spadl jen na Windows v CI. Nebyla to náhoda: po odmítnuté záloze zůstala databáze chvíli otevřená a Windows otevřený soubor nesmaže (`src-tauri/src/backup.rs`, `check`). Chybu nejdřív hledej v kódu, teprve pak v testu.

## Aktualizace z appky (1.1.0)

1. **Podpis je důležitější než adresa.** Appka má v sobě veřejný klíč a přijme jen soubor podepsaný tím soukromým. Kdo by ovládl server, podvrženou verzi stejně nenainstaluje. Jádro: `src-tauri/src/update.rs`.
2. **Napřed záloha, pak změna.** Nová verze může převést databázi a cesta zpátky nevede. `installWithBackup` v `src/db/updates.ts` proto bez zálohy vůbec nezačne.
3. **Výjimka z pravidla má být úzká.** Síť používá jeden soubor v Rustu, okno appky má připojení dál zakázané a vývojová verze updater ani nenačte.

**Co se zadrhlo:** první zkouška „kontroly při startu“ nic neověřila. Zavření okna appku jen schová do lišty, takže běžela pořád ta stará. Příště po restartu nejdřív ověřit, že běží nový proces.

## Vzhled – matné sklo

1. **Efekt ověř tam, kde poběží.** `backdrop-filter: blur()` je v CSS správně, ale okno appky na Linuxu ho v jednom režimu vůbec nenakreslí. Stejný dojem udělá gradient přišpendlený k oknu (`src/index.css`, `.panel`), a scroll zůstal kolem 60 fps.
2. **Kontrast se měří, neodhaduje.** První verze vypadala dobře, ale šedý text měl na nejsvětlejším místě 3,8 : 1. Barvy se ladily podle nejhoršího bodu ve čtyřech denních dobách.
3. **Animace, co běží pořád, je v appce v liště chyba.** Slunce se posune jen při novém čtení času (`src/features/Ambient.tsx`), v klidu appka bere 0 % CPU.

## Fáze 6 – Dokončení (1.0.0)

1. **Soubor pod běžící databází neměň.** Obnova zálohy nejdřív zkontroluje kopii, nechá ji připravenou, restartuje app a vymění ji dřív, než DB kdokoli otevře (`src-tauri/src/backup.rs`, `prepare` a `apply_pending`). Když se výměna přeruší v půlce, příští start ji dokončí. Je na to test.
2. **PIN se neukládá, ukládá se jen důkaz.** Argon2id s náhodnou solí udělá z PINu hash, ze kterého se PIN nedá přečíst, a stejný PIN má pokaždé jiný hash (`src-tauri/src/pin.rs`). Je to ale jen zámek obrazovky: kdo má soubor DB, data přečte.
3. **Závislost si před přidáním změř.** Nejnovější `tauri-plugin-dialog` by povýšil celé Tauri a přepsal přes tisíc řádků `Cargo.lock`. O verzi starší přidala 13 balíčků. Stačilo podívat se na `git diff --stat`.

**Co zdrželo:** skutečné okno Tauri šlo dřív ověřit jen ručně. Teď běží v oddělené virtuální obrazovce (headless Sway, vlastní HOME a D-Bus) a jde řídit přes inspektor WebKitu. Tak se poprvé doložila i notifikace s kliknutím a obnova s restartem.

## Fáze 5 – Dnes (0.5.0)

1. **Napoj novou věc na existující zdroj pravdy, nepiš druhou logiku.** Automatický návyk „Den bez utrácení“ nemá vlastní výpočet sérií. `listLogs` mu vyrobí logy z výdajů (`noSpendLogs` v `src/lib/habits.ts`) a matice, série, varování na Dnes i check-in je čtou jako u každého jiného návyku (`src/db/habits.ts`, `listLogs`).
2. **Podmíněný zápis jako zámek.** Check-in se pošle, jen když zápis „dnes odesláno“ opravdu změnil řádek (`claimCheckin` v `src/db/settings.ts`, `… DO UPDATE … WHERE value IS NOT excluded.value`). Tři ticky za sebou = jedna notifikace, ověřeno v prohlížeči.
3. **Proklikání najde chyby, které testy nevidí.** Všech 653 testů prošlo, ale v průvodci se rozepsaný rozpočet bez „Uložit“ tiše ztratil a „Další“ bylo až pod dlouhým seznamem kategorií. Pomohl až průchod v prohlížeči nad prázdnou DB (`src/features/settings/BudgetSetting.tsx`, `onBlur`).

## Fáze 4 – Finance a cíle (0.4.0)

1. **Mutace najdou díry, které zelené testy schovají.** U vkladů prošly všechny testy, ale kdyby `deleteDeposit` smazal všechny vklady, žádný by to nechytil. Testy doplněné v `src/db/goals.test.ts`. Pozor na mutace, které nic nezmění: `OR IGNORE` přežil jen proto, že pojistka `NOT EXISTS` zůstala v kódu.
2. **Když jeden příkaz stačí, transakce není potřeba.** Pool spojení v plugin-sql neumí bezpečné `BEGIN`/`COMMIT`. Podmíněný `INSERT` a trigger zapíší transakci i běh naráz (`src-tauri/migrations/0005_recurring.sql`, `src/db/recurring.ts`).
3. **Výpočet je potřeba zkusit na celý měsíc, ne na jeden den.** Rezervace nájmu fungovala do jeho dne, pak by limit ukázal −6 500 Kč. Oprava: vygenerované výdaje od dneška zůstávají v rezervaci (`src/db/dailyLimit.ts`). Rada našla chyby až přepočtem konkrétních dnů.

## Fáze 3 – Návyky (0.3.0)

1. **Výstup mutace si přečti, než něco napíšeš.** Commit `2ba0de6` tvrdil „mutace P6 chycena“, ale s rozbitým kódem prošly všechny testy. Přeskočený týden mezi úspěchy dává stejnou sérii jako vynechaný, takže testy rozdíl neviděly. Pomohl až test, kde přeskočený týden sousedí s vynechaným (`src/lib/habits.test.ts`, „a skipped week next to a miss“).
2. **Jeden zdroj pravdy pro výpočty.** `dayStatuses` určuje stav každého dne a série, konzistence i fáze čtou jen z něj (`src/lib/habits.ts`). „Nikdy dvakrát“ je jedna funkce `neverTwice` pro dny i týdny.
3. **Ověř knihovnu ve zdroji, ne odhadem.** Jestli sqlx páruje `$1` podle čísla, nebo podle pořadí výskytu, rozhodl kód `sqlx-sqlite/src/arguments.rs` (podle čísla). Testy na `node:sqlite` by chybu v pořadí nenašly.
