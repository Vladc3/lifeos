# Plán: Fáze 5 – Dnes (0.5.0)

**Stav:** implementováno T1–T9 (2026-12-14) · revize kódu zapracovaná · čeká na ruční K1 a K8 a sloučení · schváleno vlastníkem (2026-11-12, „ano“ na doporučení R1–R4) · v2

**Zdroj:** `docs/PRD.md` v0.8, kap. 3, 4 (HAB-07, HAB-10), 6 (CALC-10, CALC-12), 7, 9 (SYS-01, notifikace), 10, 12 (Q7) · **Větev:** `feat/phase5-dnes` · **Složitost:** Large
**ID ve fázi:** ONB-01 až ONB-05, DNE-01 až DNE-06, HAB-07, HAB-10, CALC-12, zbytek FIN-05 (generování při spuštění)
**Mimo fázi 5:** REV-01 až REV-03 (výzva k review v CALC-12 se zapojí až s tabulkou `weekly_reviews` ve fázi 6), HAB-08, NFR-05, NFR-06.

## Shrnutí

Úvodní obrazovka Dnes v mřížce karet (úkoly dne, dnešní návyky s rychlým zápisem, denní limit, hlavní cíl, rychlý výdaj), průvodce prvním spuštěním, automatický návyk „Den bez utrácení“ a ranní a večerní check-in jako systémová notifikace. Výpočty jsou čisté funkce v `src/lib`, Rust jen tiká a ukazuje okno po kliku na notifikaci.

## Odpovědi vlastníka (2026-11-12)

| # | Otázka | Odpověď |
| --- | --- | --- |
| R1 | Pořadí | PR #5 se sloučí a fáze 5 začne z `main`. Sloučení dělá vlastník (auto mode ho zablokoval), větev zatím vychází z `feat/phase4-finance-cile` |
| R2 | Kdy průvodce | Jen když chybí `onboarding_done` a v DB nejsou transakce, návyky ani cíle. Jinak se `onboarding_done` tiše nastaví |
| R3 | Zpožděný check-in | Pošle se jen v okně [čas, čas + 2 min). Po probuzení v 7:45 se ranní nepošle |
| R4 | Q7 časovač | Rust tiká, TypeScript rozhodne a spočítá obsah (CALC-12 v `src/lib`), notifikaci ukáže plugin |

**Rozhodnuto výchozí volbou (vlastník může změnit):**

- DNE-05 ukáže první cíl podle priority, který není pozastavený ani splněný, jakéhokoli typu. Měsíční příspěvek jen u spořicího, jinak progress jako na Cílech. Bez cíle karta nabídne „Přidat cíl“.
- DNE-01 „přesun jedním klikem“ přesune nehotové včerejší úkoly v jejich pořadí, kolik se vejde do 3. Zbytek zůstane ve včerejšku.
- DNE-02 podle PRD: klik = splnil, druhý klik = minimum (když návyk minimum má), další klik = prázdné. Volno se na Dnes nenastavuje, jen v matici. U počtu a času splnil = cílová hodnota, minimum = `min_value`. Výpočet hodnoty jedné buňky (`cellClick`) se přesune z `HabitsScreen.tsx` do `src/lib/habits.ts` a použijí ho obě obrazovky.
- Na Dnes jsou návyky, které jde dnes zapsat (`isLoggable`), tedy i „X× týdně“, s počtem úspěchů v týdnu („2/4 tento týden“). Zůstanou tam i po splnění týdne.
- HAB-10 návyk je typu ano/ne, denně, jen jednou (unikátní `auto_rule`). Jde pozastavit a archivovat, upravit jen název a ikonu. Archivovaný se z šablony neobnoví znovu založením, ale tlačítkem Obnovit v archivu. Buňky v matici nejdou kliknout. Do limitu CALC-06 ani do CALC-05 (fáze) nevstupuje.
- CALC-12: automatický návyk se nepočítá do ranního počtu ani do večerního seznamu „bez záznamu“ (nejde zapsat).
- Check-iny se neposílají, dokud není hotový průvodce (`onboarding_done`).
- Chybějící `checkin_morning` / `checkin_evening` = výchozí 07:30 / 21:00, prázdný řetězec = vypnuto (PRD kap. 7).
- Karta limitu se z Finance přesune na Dnes (PRD kap. 8: „FIN-10, do fáze 5“), ať limit žije na jednom místě.

## Ověřená fakta (2026-11-12)

| Fakt | Důkaz |
| --- | --- |
| `tauri-plugin-notification` 2.8.0 hlásí klik na notifikaci na Linuxu (D-Bus `ActionInvoked` „default“ → `tap`) i na Windows (vlákno čeká na odpověď notify-rust) | zdroj crate 2.8.0, `src/desktop.rs:682`, `:724` |
| Klik se hlásí jen u notifikací ukázaných po registraci handleru | doc komentář `on_action` |
| Na desktopu plugin neplánuje, ukazuje jen hned | doc komentář `show()`, PRD kap. 9 |
| Na Windows mimo instalovanou app (`target/debug`, `target/release`) se `app_id` nenastaví, toast se ukáže pod cizím jménem | `src/desktop.rs` `build()`; `build:release` je `--no-bundle` |
| 2.8.1 vyšla 2026-11-10, 2.8.0 2026-10-28 → beru **2.8.0** (starší než 2 týdny) | crates.io API |
| JS časovač může být ve schovaném WebKitGTK zpomalený | Q7 PRD, ověří T1 |
| Rust std nezná lokální čas bez nové závislosti (chrono) → Rust jen tiká, čas čte JS (`new Date()` je lokální) | std docs |
| CALC-10 už existuje jako `noSpendDays` pro návykový cíl | `src/lib/goals.ts:84` |
| Stav, série a „v ohrožení“ počítá `dayStatuses` / `habitStreak` z logů → HAB-10 jim předá logy vyrobené z transakcí | `src/lib/habits.ts:70`, `:179` |
| Limit CALC-06 je v SQL (`BUILDING_COUNT`), automatický návyk se musí vyřadit tam | `src/db/habits.ts:41` |
| Denní limit generuje opakované platby jako první krok → Dnes jako úvodní obrazovka splní FIN-05 „při spuštění“ | `src/db/dailyLimit.ts:39` |
| Tabulka `weekly_reviews` neexistuje (fáze 6) | migrace 0001–0007 |
| **Zkouška T1:** Rust tick dorazí do schovaného okna přesně každých 30 s (`document.hidden = true`, 5 ticků za sebou) → Q7 vyřešena | dev app 2026-11-12 09:19–09:21 UTC |
| **Zkouška T1:** JS `sendNotification` volá D-Bus `Notify` s akcí `default`, tedy klik se dá hlásit | `dbus-monitor` |
| Omarchy quickshell při zapnutém „Nerušit“ ztlumí a hned zavře (`NotificationClosed`, důvod 2) každou nekritickou notifikaci, i z `notify-send`. Plugin pak klik nenahlásí. K1 vyžaduje vypnuté „Nerušit“ | `dbus-monitor`, `/usr/share/omarchy/shell/plugins/notifications/Delivery.js:45` |
| Limit CALC-06 hlídají tři místa: `BUILDING_COUNT` v `createHabit`, `MAY_RETURN` pro obnovu a `limitMessage` | `src/db/habits.ts:41`, `:64`, `:127`, `src/features/habits/HabitDialog.tsx:27` |
| Logy čte `listLogs` na jednom místě, matice, série i Dnes z něj | `src/db/habits.ts:85`, `HabitsScreen.tsx:94` |
| `goalView` už počítá progress cíle jako na Cílech, `listGoals` řadí podle priority | `src/features/goals/GoalsScreen.tsx:82`, `src/db/goals.ts:44` |
| `formatMoney` dává nezlomitelné mezery, testy textů je musí skládat přes `formatMoney` | `src/lib/money.ts:18` |

## Změny PRD ke schválení (PRD v0.9)

| # | Změna | Proč |
| --- | --- | --- |
| E1 | Q7 vyřešena: Rust posílá každých 30 s událost `checkin-tick`, frontend rozhodne podle lokálního času a odeslaných dnů (`settings.checkin_sent_morning` / `_evening` = datum), ukáže notifikaci a zapíše datum. Tolerance 2 minuty | R3, R4 |
| E2 | ONB-01 „prázdná DB“ = chybí `onboarding_done` a nejsou transakce, návyky ani cíle | R2 |
| E3 | CALC-12: automatický návyk se do počtu ani do seznamu nepočítá. Výzva k review se zapojí ve fázi 6 (REV-01). CALC-05 a CALC-06: automatický návyk se do fáze ani limitu nepočítá. Check-iny až po průvodci | Nejde zapsat; tabulka review ještě není |
| E7 | DNE-02: na Dnes i návyky „X× týdně“ s počtem v týdnu. Druhá akce = minimum, volno jen v matici | Upřesnění PRD, které týdenní návyky nezmiňuje |
| E8 | ONB-01: 3 kroky (rozpočet včetně limitů kategorií, návyky, cíl) + závěrečná obrazovka ONB-05 | Sjednocení ONB-01 a ONB-05 |
| E4 | Kap. 7 `daily_tasks.position` 1–3, UNIQUE(date, position) = max 3 na den v DB | DB omezení místo kódu |
| E5 | Kap. 8: Finance bez karty limitu, limit je na Dnes (DNE-03) | Konec „do fáze 5“ |
| E6 | DNE-05 a DNE-01 podle výchozích voleb výše | Upřesnění |

## Rozhodnutí

| # | Rozhodnutí | Proč |
| --- | --- | --- |
| F1 | Migrace 0008: `daily_tasks` (date, title 1–80 znaků, done 0/1, position 1–3, UNIQUE(date, position)), `habits.auto_rule` (`NULL` / `no_spend`) + částečný UNIQUE index | E4, HAB-10 jen jednou |
| F2 | Přidání úkolu jedním `INSERT … SELECT` s nejmenší volnou pozicí, 0 řádků = plno | Atomické bez transakce (pool) |
| F3 | HAB-10: `noSpendLogs(spendDates, startDate, today)` v `src/lib` vyrobí logy `done`/`missed` pro dny od startu do včerejška, dnešek bez logu (`pending`). `listLogs(db, today)` je přidá k uloženým, takže matice, série, Dnes i CALC-12 je dostanou bez další práce. Data výdajů: nový dotaz od nejstaršího `start_date` automatického návyku, jen výdaje bez `recurring_id`. Pauzy řeší stávající `dayStatuses`. `setLog` automatický návyk odmítne | Žádná druhá logika sérií, i přes hranici měsíce |
| F4 | `BUILDING_COUNT` (a tím `createHabit` i `MAY_RETURN`) počítá jen `auto_rule IS NULL`, automatický návyk projde podmínkou `OR auto_rule IS NOT NULL`. `syncPhases` a `limitMessage` ho vyřadí | CALC-06, revize |
| F5 | `src/lib/checkin.ts`: `dueCheckin(now, settings)` a `checkinContent(input)` (CALC-12), čisté a testované. Okno [čas, čas + 2 min) nepřeteče přes půlnoc. Dnešek se bere z čerstvého `new Date()` při každém ticku. Den se nejdřív „zabere“ podmíněným upsertem (`… WHERE value IS NOT $dnes`) a notifikace se pošle, jen když se změnil 1 řádek | Při chybě zápisu by jinak chodila každých 30 s |
| F6 | Rust: vlákno `loop { sleep 30 s; emit("checkin-tick") }`; `on_action` při `tap` → `show_main_window` + `emit("open-today")` | R4, Ověřená fakta |
| F7 | Notifikaci ukáže JS `sendNotification` z `@tauri-apps/plugin-notification`; když klik z JS notifikace nedojde do Rust handleru, T1 přepne na Rust příkaz `show_checkin(title, body)` | Méně kódu, rozhodne T1 |
| F8 | Dnes karty v `src/features/today/`, karta limitu se přesune z `FinanceScreen.tsx` (stejná komponenta) | Jedno místo |
| F9 | Průvodce v `src/features/onboarding/`, používá `BudgetSetting`, limity kategorií (`updateCategory`), `createHabit`, `HABIT_TEMPLATES`, `GoalDialog` a autostart z Nastavení. Přeskočený rozpočet nic nezapíše | Žádné nové formuláře tam, kde už jsou |
| F11 | `shouldOnboard`: chybí `onboarding_done` a zároveň nejsou transakce, opakované platby, návyky, cíle, investice, `monthly_budget` ani kategorie s limitem. Jinak klíč tiše nastaví. Výchozí kategorie z migrace 0003 se nepočítají | Revize: nastavená DB bez transakcí |
| F12 | Přesun úkolů: pro každý nehotový včerejší (podle pozice) jeden `UPDATE … SET date = dnes, position = (nejmenší volná)` s podmínkou, že volná existuje | Atomické po řádcích, UNIQUE hlídá |
| F13 | DNE-05: `topGoal` = `listGoals(...).find(není pozastavený ani splněný)`, karta použije exportovaný `goalView` | Žádný druhý výpočet progresu |
| F10 | Nové závislosti: `tauri-plugin-notification = "=2.8.0"` a `@tauri-apps/plugin-notification` 2.8.0, oprávnění `notification:default` | PRD kap. 9 ho jmenuje; jediný způsob notifikace bez vlastního D-Bus/WinRT kódu |

## Povinné testy (ručně spočítané, před kódem)

| # | Funkce | Vstup | Očekáváno |
| --- | --- | --- | --- |
| P1 | `dueCheckin` | 07:30:00, nastaveno „07:30“, dnes neodesláno | `morning` |
| P2 | `dueCheckin` | 07:31:59 / 07:32:00 / 07:29:59 | `morning` / null / null |
| P3 | `dueCheckin` | 07:30, `checkin_sent_morning` = dnes | null |
| P4 | `dueCheckin` | klíč chybí, 21:00:30 | `evening` (výchozí 21:00) |
| P5 | `dueCheckin` | klíč „“ (vypnuto), 07:30 | null |
| P6 | `checkinContent` ranní | 3 dnešní návyky, z toho 1 automatický; limit 26 539 hal. | text obsahuje „2“ návyky a „265,39 Kč“ |
| P7 | `checkinContent` ranní | bez rozpočtu (limit null), 0 návyků | bez částky, text o žádném návyku |
| P8 | `checkinContent` večerní | bez záznamu Čtení a Pitný režim, utraceno 75 900 hal. | obsahuje „Čtení, Pitný režim“ a „759 Kč“ |
| P9 | `checkinContent` večerní | vše zapsané, utraceno 0 | jen shrnutí dne, žádný seznam |
| P10 | `noSpendLogs` | start 2026-11-01, dnes 11-12, ruční výdaje 1.–4., 6., 8.–10., 5. jen opakovaná | `done` 5., 7., 11.; `missed` 1.–4., 6., 8.–10.; 12. bez logu |
| P10b | `noSpendLogs` přes hranici měsíce | start 2026-10-30, dnes 11-02, výdaj 10-31 (ruční), příjem 11-01 | `done` 10-30, `missed` 10-31, `done` 11-01 (příjem se nepočítá); 11-02 bez logu |
| P11 | HAB-10 série | logy z P10 | série 1, `atRisk = false` (9. a 10. missed za sebou = 0, pak 11. done) |
| P12 | `addTask` | 3 úkoly na den | 4. vrátí „full“ a nevloží nic |
| P13 | `addTask` | pozice 1 a 3 obsazené | nový dostane 2 |
| P14 | `carryOver` | včera 3 nehotové (poz. 1–3), dnes 1 na poz. 1 | včerejší 1 → dnes 2, včerejší 2 → dnes 3, včerejší 3 zůstane |
| P14b | `carryOver` s mezerami | včera nehotové poz. 1 a 3, hotový 2; dnes úkol na poz. 2 | včerejší 1 → dnes 1, včerejší 3 → dnes 3, hotový zůstane |
| P15 | CALC-06 | 3 budující + automatický; pak automatický pozastavit a obnovit | 4. budující zablokovaný, automatický jde vytvořit i obnovit |
| P16 | auto_rule | druhý `no_spend` | DB odmítne (UNIQUE) |
| P17 | `shouldOnboard` | chybí klíč + prázdná DB / + 1 transakce / + jen `monthly_budget` / + jen limit kategorie / klíč „1“ | true / false (klíč nastaven) / false / false / false |
| P18 | `topGoal` | Dovolená pozastavená, Kurz splněný, Zábava aktivní | Zábava |
| P19 | `cellClick` na Dnes | návyk s minimem: prázdné → ? → ? → ?; bez minima: prázdné → ? → ? | splnil → minimum → prázdné; splnil → prázdné |
| P20 | Zabrání dne | dva ticky po sobě v 07:30 | jen první změní řádek (1), druhý 0 → jedna notifikace |
| P21 | `dueCheckin` u půlnoci | nastaveno 23:59, čas 00:00:30 dalšího dne | null |

## Úkoly (svislé řezy)

| # | Řez | Obsah | Ověří |
| --- | --- | --- | --- |
| T1 | Zkouška notifikací | Plugin 2.8.0, oprávnění, Rust tick + `on_action`, minimální JS: tick → notifikace → klik → okno + `open-today`. Měřit tick ve schovaném okně 3 min | K1, F7 |
| T2 | Schéma | 0008, testy schématu (P16), `migrations.lock`, Rust `migrations.rs` | testy |
| T3 | DNE-01 | `src/lib/dailyTasks.ts`, `src/db/dailyTasks.ts` (P12–P14), karta úkolů | K2 |
| T4 | HAB-10 | `noSpendLogs` (P10, P11), `auto_rule` v `createHabit`, šablona „Den bez utrácení“, matice jen pro čtení, P15 | K3 |
| T5 | DNE-02, DNE-04 | Karta dnešních návyků, klik přes `setLog` + `nextCellStatus`, varování „Nikdy dvakrát“ | K4 |
| T6 | DNE-03, 05, 06 | Přesun karty limitu, `topGoal` (P18), tlačítko výdaje, Dnes jako mřížka | K5 |
| T7 | HAB-07, CALC-12 | `checkin.ts` (P1–P9), hook v App, Nastavení → Systém: časy a vypínače | K6, K7 |
| T8 | ONB-01 až 05 | `shouldOnboard` (P17), průvodce 4 kroky, přeskočení | K8 |
| T9 | Dokončení | PRD v0.9 (E1–E6), verze 0.5.0 (package.json, Cargo.toml, tauri.conf.json), README, `learning.md`, demo: úkoly a automatický návyk, `onboarding_done` | K9 |

## Kontrolní seznam (ruční)

| # | Kontrola | Očekávaný výsledek |
| --- | --- | --- |
| K1 | Vypnout „Nerušit“ v Omarchy. Nastavit check-in na teď + 1 min, okno zavřít do lišty | Notifikace přijde do 30 s po čase, klik otevře okno na Dnes |
| K2 | Dnes: přidat 3 úkoly, 4. nejde; odškrtnout, smazat; s úkoly ze včerejška (demo) „Přesunout na dnes“ | Max 3, přesun jedním klikem |
| K3 | Návyky → Přidat → šablona Den bez utrácení; matice | Buňky podle výdajů, klik nic nedělá, limit 3 počítá jen budující ruční návyky |
| K4 | Dnes: klik na návyk, znovu klik | Splnil → minimum, matice v Návycích ukáže totéž; u návyku v ohrožení varování |
| K5 | Dnes: limit, hlavní cíl, „Nový výdaj“ | Stejná čísla jako dřív ve Finance, Finance už kartu nemá |
| K6 | Nastavení → Systém: vypnout ranní, změnit večerní | Uloží se, vypnutý nepřijde |
| K7 | Ranní nastavit na čas před 3 minutami, spustit app | Nic nepřijde |
| K8 | Prázdná dev DB, spustit; projít průvodce (autostart **odškrtnout**, jinak se po přihlášení spustí `target/debug`); znovu spustit | Průvodce jednou, rozpočet a limity, návyky (max 3), cíl, časy uložené |
| K9 | `npm run demo`, regrese fází 1–4 (K1–K11 z F4 zkráceně), reálná DB beze změny | Funguje |

## Rizika

| Riziko | Pravd. | Ochrana |
| --- | --- | --- |
| Tick ve schovaném okně nedojde do JS | Střední | T1 měří; záloha: obsah předpočítat při každém zobrazení okna a Rust ukáže notifikaci sám |
| Mako / jiný daemon neposílá `ActionInvoked` „default“ | Nízká | K1 |
| Průvodce přepíše rozpočet existujícího uživatele | Střední | R2, P17 |
| Karta limitu na Dnes počítá jinak než Finance | Nízká | Stejná komponenta a `loadDailyLimit` |
| Windows toast bez `app_id` u `--no-bundle` | Střední | Zapsat do README, v CI jen build |

## Akceptace

- [ ] ONB-01 až ONB-05 (K8: průvodce ověřen v prohlížeči, autostart v Tauri ručně)
- [x] DNE-01 až DNE-06 (K2, K4, K5)
- [ ] HAB-07, CALC-12 (K6, K7 a obsah ověřeny v prohlížeči; K1 klik na skutečnou notifikaci ručně)
- [x] HAB-10 (K3)
- [x] `npm test`, `npm run lint`, `cargo test`, `cargo clippy -- -D warnings`, `cargo fmt --check`
- [ ] Verze 0.5.0, tag `v0.5.0` po sloučení

## Odchylky a poznámky z implementace

| Řez | Poznámka |
| --- | --- |
| T4 | Automatický návyk zakládá samostatná `createNoSpendHabit` (ne `auto_rule` v `createHabit`). `setLog` ho odmítne čtením před zápisem, ne v SQL (jeden uživatel) |
| T5 | `cellClick` vrací stav i hodnotu, matice i Dnes ho volají; na Dnes se volno přeskočí |
| T6 | „Přidat cíl“ na Dnes přepne na Cíle (dialog otevírá jen průvodce). Karta limitu generuje platby sama, Finance kartu nemá |
| T7 | Večerní „utraceno“ = všechny dnešní výdaje včetně opakovaných (`spentOn`), PRD říká „celkem“ |
| T8 | Návyky v průvodci se přidávají tlačítkem hned (ne zaškrtnutím a uložením na konci), limit tak hlídá `createHabit`. Rozpočet se ukládá i při opuštění pole |
| Revize | Rozdělaný průvodce se vrací (`onboarding_started`), check-in nejdřív spočítá obsah a až pak zabere den. Mimo fázi 5: archivace kategorie s aktivní opakovanou platbou (fáze 4), samostatná oprava |
| Ověření | UI v prohlížeči přes mock IPC a most na `node:sqlite` nad kopií dev DB a nad prázdnou DB. Skutečný klik na notifikaci a autostart jdou ověřit jen v Tauri |
