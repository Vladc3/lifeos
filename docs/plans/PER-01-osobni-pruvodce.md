# Plán: Osobní průvodce (PER-01 až PER-03, verze 1.5.0)

Zadání vlastníka 2026-12-23: krátký onboarding podle cílovky a jména, aby appka působila jako asistent, i když je to jen kód.

**Stav:** čeká na schválení.

## Co uživatel uvidí

| ID | Co | Pravidla |
| --- | --- | --- |
| PER-01 | První krok průvodce se navíc zeptá na jméno a „Co tě vystihuje?“: student, sportovec, podnikatel, nic z toho | Obojí nepovinné, vystihovat může víc věcí. Obojí jde změnit v Nastavení. Kdo appku už používá, průvodce znovu neuvidí a jméno si doplní v Nastavení |
| PER-02 | Podle výběru se seřadí nabídka návyků a předvyplní návrh prvního cíle | Jen návrh, nic se nezaloží samo. Limit 3 návyků platí dál |
| PER-03 | Nahoře na Dnes pozdrav podle denní doby a jedna věta, co je teď důležité | „Dobrý večer, Vova. Čtení včera chybí, dnes ho nevynechej.“ Bez jména jen pozdrav. Jméno se použije i v titulku check-inu, zamčená appka ho neukáže |

## Jak se vybere věta

Čistá funkce `src/lib/brief.ts`: dnešek, čas a data dovnitř, jedna věta ven. Vyhrává první, co platí:

1. návyk v ohrožení (CALC-03),
2. dnešní limit je pod nulou (CALC-07),
3. další dnešní událost z kalendáře (KAL-01),
4. nehotový hlavní úkol,
5. večer nezapsané návyky,
6. v neděli chybí review (REV-01),
7. všechno hotovo.

## Rozhodnutí

| Rozhodnutí | Proč |
| --- | --- |
| Pravidla, ne AI model | Funguje offline a zdarma, data zůstávají na disku a každá věta jde otestovat |
| Appka se nevydává za AI | Uživatel by čekal, že jí může psát |
| Jedna věta, ne seznam | Zbytek už na Dnes je |
| Jméno a výběr v tabulce `settings` | Bez migrace. Jsou tedy i v záloze |
| Texty bez rodu a skloňování jména | Rod neznáme a jméno appka skloňovat neumí: „Dobrý večer, Vova“ |

## Postup

1. PRD: PER-01 až PER-03, úprava ONB-01 a DNE.
2. Testy `src/lib/brief.test.ts` (pořadí pravidel, hranice denní doby, bez dat, bez jména), pak funkce.
3. Průvodce a Nastavení ve 4 jazycích.
4. Důkaz v okně: nový profil jako student a jako sportovec, stávající profil bez průvodce, zamčená appka bez jména v notifikaci.
