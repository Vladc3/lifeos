# Daypane – PRD

Verze 1.8.1 · 2026-12-25 · vlastník: Vova

## 1. Přehled

Daypane je lokální desktop aplikace pro jednoho uživatele. Spojuje budování návyků a osobní finance v jednom okně. Uživatel si návyky i finanční cíle definuje sám.

- **Uživatel:** jeden člověk (student), žádné účty ani přihlašování.
- **Platformy:** Windows 10/11 a Linux (Arch / Omarchy, Hyprland na Waylandu).
- **Jazyk UI:** angličtina (základ), čeština, slovenština, polština. Měna: EUR, CZK, PLN (NFR-09).

**Problém:** vlastník dnes návyky ani peníze nesleduje, nosí je v hlavě. Aplikace na návyky už zkoušel a vzdal je ze 3 důvodů. Daypane řeší každý z nich:

| Proč jsem přestal | Odpověď v Daypane |
| --- | --- |
| Zapomněl jsem app otevřít | App běží v liště, spouští se po přihlášení a 2× denně se ozve (SYS-01, SYS-02, HAB-07) |
| Zapisování bylo moc práce | Zápis do 5 s, jedna klávesová zkratka (princip 3, FIN-01, DNE-02) |
| Ztratil jsem sérii a vzdal to | „Nikdy dvakrát“: jeden výpadek sérii nezničí (CALC-03) |

App se používá ráno (plán dne, kolik můžu utratit) a večer (dopsat návyky a výdaje).

**Proč projekt vzniká:** vlastník ho bude denně používat, je to jeho portfolio a učí se na něm líp stavět s AI (rozumět kódu, který AI píše, lepší workflow, rychlejší dodání). Postup je veřejný (kap. 11).

**Úspěch MVP (1.0.0):**

- Vlastník app používá 30 dní po sobě (každý den aspoň jeden záznam).
- Zápis výdaje i odškrtnutí návyku trvá do 5 s (NFR-04).
- „Na dnešek máš“ odpovídá ručnímu výpočtu podle CALC-14.

**Principy**

1. **Local-first:** data jsou jen na disku uživatele, žádný server ani síť.
2. **Ruční zadávání financí:** žádné napojení na banku ani import výpisů.
3. **Rychlost zápisu:** zapsat výdaj nebo odškrtnout návyk musí jít do 5 sekund.
4. **Pravidla zabudovaná v produktu:** app aktivně brání špatným vzorcům (moc návyků najednou, ztráta série po jednom výpadku).
5. **Tmavý, číselný styl:** velká čísla a procenta, minimum dekorací.

## 2. Rozsah

**V MVP:** první spuštění (onboarding), Dnes, Návyky, Týdenní review, Finance a finanční cíle, běh v liště s ranním a večerním check-inem, Nastavení (záloha, PIN zámek).

**Investice** se v MVP evidují ručně: účet, aktuální hodnota a plánovaný měsíční vklad (FIN-12). Napojení na broker nebo kurzy je mimo rozsah.

**Mimo rozsah MVP:**

- napojení na banku, import výpisů, síťová komunikace mimo výjimky v NFR-02
- zápis do cizího kalendáře a přihlašování účtem Google nebo Apple
- cloud sync, více uživatelů, mobilní verze
- AI funkce
- připomínka v samostatném čase pro každý návyk (od 1.8.1 je, HAB-13)
- přepočet měn a účty v různých měnách (jazyky a volba měny jsou od 1.2, NFR-09)
- šifrování databáze (SQLCipher): tauri-plugin-sql ho nepodporuje, ochranu dat na disku zajišťuje šifrování disku v OS
- modul Škola (deadliny, maturita) a měsíční report návyky × finance (plánováno po MVP)

## 3. První spuštění a Dnes

**První spuštění (onboarding)**

| ID | Požadavek | Akceptační kritérium |
| --- | --- | --- |
| ONB-01 | Při prázdné DB se spustí průvodce v 5 krocích: jazyk a měna (NFR-09) → kde co je (ONB-06) → rozpočet → návyky → první cíl, pak závěr ONB-05 | Po dokončení nebo přeskočení se už nezobrazí. Prázdná DB = chybí `onboarding_done` a nejsou transakce, opakované platby, návyky, cíle, investice, `monthly_budget` ani limit kategorie (výchozí kategorie se nepočítají). Jinak se `onboarding_done` tiše nastaví. Rozdělaný průvodce (`onboarding_started`) se při dalším spuštění ukáže znovu |
| ONB-02 | Krok peníze: zůstatky účtů, opakované platby a příjmy, dobrovolný měsíční strop a limity kategorií (kap. 10) | Všechno jde přeskočit. Limit kategorie 0 = bez limitu. Sledování peněz jde rovnou vypnout (FIN-16) |
| ONB-03 | Krok návyky: výběr z šablon nebo vlastní, max 3 | 4. výběr nejde označit, zobrazí se důvod (CALC-06) |
| ONB-04 | Krok cíl: volitelně první finanční cíl | Jde přeskočit |
| ONB-05 | Konec průvodce: „Spouštět po přihlášení“ (SYS-02) a časy check-inů (HAB-07) | Zaškrtávátko je výchozí zapnuté, časy předvyplněné 7:30 a 21:00. Obojí jde později změnit v Nastavení |
| ONB-06 | Krok „Kde co je“: seznam obrazovek a k čemu jsou | Je hned za jazykem, nic nenastavuje |
| ONB-07 | Každá obrazovka se při prvním otevření představí: co na ní je a jak začít | „Rozumím“ úvod schová natrvalo (`settings.intro_seen`, moduly oddělené čárkou). Nastavení → Systém je umí ukázat znovu. Nic neblokuje |

**Modul Dnes (úvodní obrazovka)**

| ID | Požadavek | Akceptační kritérium |
| --- | --- | --- |
| DNE-01 | 3 hlavní úkoly dne: přidat, odškrtnout, smazat | Max 3 úkoly na den. Nehotové úkoly z dřívějška čekají pod nimi, dokud je uživatel neodškrtne, nepřesune na dnes nebo nesmaže. Každý zvlášť, nebo všechny naráz, kolik se vejde do 3. Před smazáním se appka zeptá |
| DNE-02 | Dnešní naplánované návyky s rychlým zápisem | Jeden klik = splnil, druhá akce = minimum (když ho návyk má), další = prázdné. Volno jen v matici. U počtu/času jde zapsat skutečné číslo a je vidět součet týdne. Zobrazí se návyky, které jde dnes zapsat, i „X× týdně“ s počtem úspěchů v týdnu. Automatický návyk HAB-10 ne. Změna se hned promítne do matice |
| DNE-03 | Karta „Na dnešek máš“ | Hodnota a stav podle CALC-14: zbývá, dnes přes (a kolik vychází na zítra), nevychází do výplaty. Je to jedna z karet v pravém sloupci, ne hlavní prvek obrazovky. Rozdělení, výpočet po řádcích (součet vždy sedí) a posledních 7 dní jsou až po rozkliknutí. Kategorie přes limit se vypíšou. Bez zůstatků a stropu karta nabídne doplnění |
| DNE-04 | Připomenutí vynechaného návyku | Jen v den, kdy jde návyk splnit, a jen když ještě není zapsaný (CALC-03). Bez výčitky |
| DNE-05 | Nejdůležitější finanční cíl | První cíl podle priority, který není pozastavený ani splněný, jakéhokoli typu. Progress jako na Cílech, měsíční příspěvek (CALC-08) u spořicího. Bez cíle karta nabídne „Přidat cíl“ |
| DNE-06 | Tlačítko rychlého zápisu výdaje | V kartě peněz (DNE-03), otevře FIN-01 |

## 4. Návyky a týdenní review

| ID | Požadavek | Akceptační kritérium |
| --- | --- | --- |
| HAB-01 | Vytvoření vlastního návyku. Pole: název, ikona, identita, typ (ano/ne / počet / čas), cílová hodnota + jednotka, frekvence (denně / vybrané dny / X× týdně), kotva, minimální verze (text), minimální hodnota (u typu počet/čas) | Povinné: název (1–40 znaků), typ, frekvence. U typu počet/čas je povinná cílová hodnota > 0. Minimální hodnota je volitelná, 0 < min < cíl |
| HAB-02 | Úprava, pozastavení, archivace a smazání (SYS-05) návyku | Pozastavený návyk nemá naplánované dny a jeho série se nemění. Archivace nemaže záznamy. Archivované návyky jsou v samostatném seznamu a jdou obnovit. Změna frekvence přepočítá minulost (s varováním), změna cíle ne (stav se ukládá při zápisu). Typ po založení nejde změnit. Archivované dny se počítají jako pauza, obnova návyk rovnou spustí (limit CALC-06 platí) |
| HAB-03 | Měsíční matice: řádky = návyky, sloupce = dny | Buňka ukazuje stav (splnil / minimum / vynechal / volno / čeká / nenaplánováno). Klik cykluje stavy. Budoucí naplánované dny jde nastavit jen na volno (CALC-02), jinak nejdou upravit. Přepínání měsíců. Cyklus kliku: prázdné → splnil → minimum → prázdné, navíc volno (budoucí jen volno ↔ prázdné). U počtu/času klik otevře zápis skutečné hodnoty, nejvýš 2 desetinná místa (0 záznam smaže), a řádek ukazuje součet měsíce |
| HAB-04 | Série (streak) u každého návyku | Podle CALC-02 a CALC-03. Stav „v ohrožení“ je vizuálně odlišený |
| HAB-05 | Limit 3 návyků ve fázi budování | Podle CALC-06. Při pokusu o 4. se zobrazí důvod a nejmenší počet dní, který nejbližšímu návyku zbývá do zaběhnutí (66 − stáří návyku ve dnech). Když nejbližší návyk má ≥ 66 dní, ale konzistenci pod 80 %, místo čísla text o chybějící konzistenci; u `weekly_count` v týdnech do 9 |
| HAB-06 | Fáze návyku: budování → zaběhnutý | Podle CALC-05. Přechod se uživateli oznámí |
| HAB-07 | Ranní a večerní check-in: systémová notifikace ve 2 nastavených časech (výchozí 7:30 a 21:00) | Obsah podle CALC-12. Každý check-in jde v Nastavení vypnout. Klik na notifikaci otevře Dnes. Max 1 ranní a 1 večerní za den. Když app v daný čas neběžela, check-in se dodatečně neposílá: posílá se jen v okně [čas, čas + 2 min). Nechodí před dokončením průvodce. Funguje na Windows i Linuxu |
| HAB-08 | Statistiky | Konzistence měsíce v % (CALC-04), trend konzistence po dnech, top 5 návyků, hlasy pro identitu (počet úspěšných dní na identitu za měsíc) |
| HAB-09 | Šablony návyků | Při vytváření jde vybrat šablonu z kap. 10 a upravit ji |
| HAB-10 | Automatický návyk „Den bez utrácení“ | Stav se počítá z transakcí podle CALC-10 a ručně nejde změnit |
| HAB-11 | Návyk, kde je cíl strop („nejvýš 5 cigaret“) | Zaškrtávátko u typu počet/čas. Splněno = zapsaná hodnota ≤ cíl, i 0. Minimum nemá. Klik na Dnes i v matici se vždy zeptá na číslo |
| HAB-12 | Cíl jako součet za týden („25 km týdně“) | Frekvence „Součet za týden“ u typu počet/čas. Každé zapsané číslo se přičte bez ohledu na dny a rozdělení. Týden je splněný, když součet ≥ cíl. Nemá minimum ani strop. Změna cíle přepočítá i minulé týdny (s varováním). Klik na Dnes se zeptá na číslo |
| HAB-13 | Připomenutí návyku ve vlastní čas | Nepovinné. Přijde jen v den, kdy jde návyk zapsat, a jen když zapsaný není. Jako HAB-07 se později neposílá |
| REV-01 | Týdenní review | V neděli se na Dnes nabídne review aktuálního týdne. 3 textová pole: co šlo, co nešlo, co změním. V modulu Review jde vyplnit nebo upravit review kteréhokoli minulého týdne (jedno na týden) |
| REV-02 | Přehled týdne v review | Konzistence každého návyku za týden + celkové výdaje týdne podle kategorií |
| REV-03 | Historie review | Seznam minulých review, řazeno od nejnovějšího |

**Deník**

| ID | Požadavek | Akceptační kritérium |
| --- | --- | --- |
| DEN-01 | Denní zápis: volný text, nálada a energie 1–5. Karta „Jaký byl den?“ na Dnes a stejné pole v modulu Deník | Jeden zápis na den, každé pole je nepovinné. Ukládá se sám po dopsání, při odchodu z pole, dne i modulu. Úplně prázdný zápis se smaže. Minulé dny jde doplnit a upravit, budoucí ne |
| DEN-02 | Pohled na den: zápis, úkoly, návyky a útrata vybraného dne pohromadě | Čte se z existujících tabulek, nic se nekopíruje. Návyk, který ten den nebyl na plánu nebo byl pozastavený, chybí. U „X× týdně“ se minulý den bez záznamu neukazuje, není to výpadek |
| DEN-03 | Seznam zapsaných dní od nejnovějšího a hledání v textu | Nezáleží na velikosti písmen ani diakritice |

### Kalendář

| ID | Požadavek | Pravidla |
|---|---|---|
| KAL-01 | Události dneška z připojených kalendářů na Dnes, události vybraného dne v Deníku | Celodenní první, pak podle času v místním čase. Opakované, přesunuté a zrušené výskyty se počítají. Bez kalendáře karta není. Pod dneškem jsou i zítřejší události. Check-in události neukazuje |
| KAL-02 | Připojení kalendáře, který uživatel už má (Google, Apple iCloud, jiný), přes iCal adresu v Nastavení → Kalendář | Jen čtení a jen https (webcal se převede). Adresa je tajná: soubor vedle databáze, mimo zálohy, po uložení se neukazuje. Nejvýš 5 MB a 20 s, dotaz nejvýš jednou za 30 minut nebo tlačítkem. Bez sítě platí poslední obsah s časem |
| KAL-03 | Obrazovka Kalendář: měsíc nebo týden a vedle vybraný den | V jednom dni vlastní události, události z připojených kalendářů, úkoly, opakované platby (minulé podle zápisů, budoucí podle plánu) a termíny cílů. Bez sledování peněz (FIN-16) platby a cíle chybí. První den týdne jde změnit na neděli, platí to jen tady: série a uložené týdny začínají pondělím |
| KAL-04 | Vlastní události: název, den, od–do nebo celý den, opakování denně, týdně, měsíčně nebo ročně, nepovinný poslední den | Ukládají se jen do appky. Přesun tažením nebo změnou data. U opakované jde změnit, přesunout i smazat jen jeden den, ten den a všechny další, nebo všechny. Konec dřív než začátek znamená další den (noční směna) a ukáže se i v něm. Tažení mění jen jeden den. 31. v kratším měsíci je jeho poslední den. Dnešní události jsou i na Dnes a v Deníku |
| KAL-05 | Úkoly na libovolný den | Stejná tabulka i limit 3 na den jako DNE-01. Ve svůj den je úkol na Dnes. Na plný den přesunout nejde a appka řekne proč |
| KAL-06 | Připomenutí vlastní události | Nikdy, na začátku, 10 minut, hodinu nebo den předem, celodenní v 9:00 ten den nebo den předem. Nová událost má 10 minut. Zmeškané po uspání nebo startu přijde, dokud událost nezačala. Zamčená app (NFR-06) neukáže název ani čas. Události z připojených kalendářů připomíná jejich vlastní appka |

## 5. Finance a finanční cíle

| ID | Požadavek | Akceptační kritérium |
| --- | --- | --- |
| FIN-01 | Rychlý zápis transakce (Ctrl+N kdekoli v app). Pole: částka, typ (výdaj / příjem / převod, viz FIN-14), kategorie, účet (předvyplněný naposledy použitý), datum (výchozí dnes), poznámka | Fokus je hned na částce, Enter uloží. Nabízí se jen kategorie zvoleného typu, jdou vybrat klávesnicí. Částka > 0, max 2 desetinná místa, desetinná čárka i tečka |
| FIN-02 | Seznam transakcí | Po dnech s denním součtem výdajů. Filtr podle měsíce, kategorie a účtu, hledání v poznámce, kategorii a účtu (bez ohledu na diakritiku a velikost písmen), úprava, smazání s potvrzením. Bez filtru kategorie jsou v seznamu i převody a vklady do investic z účtu |
| FIN-03 | Správa kategorií | Přidat, upravit (název, ikona, barva, typ výdaj/příjem, měsíční limit jen u výdajových), archivovat. Kategorie s transakcemi nejde smazat, jen archivovat. Ikona se vybírá z 24 kreslených ikon a má barvu kategorie. V DB je uložená jako emoji, emoji bez kresby se ukáže jako krabice. Změna typu kategorie změní i typ jejích transakcí, předtím se app zeptá s počtem dotčených transakcí |
| FIN-04 | Rozpočet měsíce | Celkový rozpočet (bar všech výdajů měsíce proti `settings.monthly_budget`, bez nastaveného rozpočtu odkaz do Nastavení) + progress bar na každou kategorii s limitem > 0: zelená do 80 %, oranžová 80–100 %, červená nad 100 % |
| FIN-05 | Opakované platby | Definice: název, částka, kategorie, účet, den v měsíci. Přidat, upravit, archivovat, smazat (SYS-05). Při načtení Finance a Cíle a při návratu do okna se vytvoří chybějící transakce za všechny měsíce od prvního měsíce platby až do dneška (CALC-11). Ve fázi 5 přibude spuštění app |
| FIN-06 | Vlastní finanční cíle, 3 typy: spořicí, limitový, návykový | Libovolný počet. Přidat, upravit, pozastavit, archivovat, obnovit, smazat (SYS-05). Limitový cíl jde obnovit, jen když jeho kategorie není v archivu. Validace podle typu (spořicí: částka + termín v budoucnu, limitový: kategorie + částka, návykový: počet dní 1–31) |
| FIN-07 | Vklady do spořicího cíle | Vklad není výdaj, datum nejde v budoucnu, vklad jde smazat. Snižuje zbývající příspěvek měsíce (CALC-08). Splnění se počítá ze všech vkladů včetně tohoto měsíce a nastane hned po dosažení cílové částky. Smazání vkladu nebo zvýšení cílové částky ho může zrušit |
| FIN-08 | Priorita cílů | Řazení přetažením i tlačítky. Volné peníze = B − S − rezervace investic − `U` − vklady cílů tento měsíc (CALC-07). Cíle podle priority: když se zbylý příspěvek nevejde, cíl se označí a přeskočí, další menší se může vejít. Pozastavené cíle a cíle bez zbylého příspěvku se neoznačují. Bez rozpočtu se neoznačuje nic |
| FIN-09 | Měsíční přehled | Graf výdajů po dnech (příjem jen jako číslo, jinak by výdaje nebyly vidět), rozdělení výdajů podle kategorií, součty měsíce |
| FIN-10 | Denní limit | Výpočet podle CALC-07, zobrazení na Dnes (DNE-03) |
| FIN-11 | Grafický přehled financí | Na obrazovce Cíle: útrata měsíce proti rozpočtu, spořicí cíle a jejich plnění, součet hodnoty investic a vklady měsíce |
| FIN-12 | Investice | Účet: název, ikona, aktuální hodnota, měsíční vklad. Přidat, upravit, archivovat, obnovit, smazat (SYS-05). Vklad není výdaj, zvýší hodnotu a jde smazat. Hodnotu jde přepsat, dosavadní vklady pak v ní jsou a jejich smazání ji nezmění. Vklad může jít z účtu (sníží jeho zůstatek), nebo odjinud |
| FIN-13 | Účty | Název, ikona, zůstatek (CALC-13). Na začátku Běžný, Hotovost a Spořicí, zůstatek doplní uživatel. Přidat, upravit, opravit zůstatek (transakce se nezmění), archivovat, obnovit, smazat (SYS-05). Archivovat jde jen účet s nulou, bez pozdějších transakcí a bez aktivní opakované platby, poslední účet nikdy. Účet smí do minusu, je pak červeně |
| FIN-14 | Převody mezi vlastními účty | Částka, z účtu, na účet, datum, poznámka. Převod není výdaj ani příjem: strop (CALC-07) ani Den bez utrácení (CALC-10) se nezmění. Peníze na den (CALC-14) sníží převod na účet mimo běžné utrácení, převod zpátky je zvýší, mezi běžnými účty se nemění. Jde upravit a smazat |
| FIN-15 | Celkem peněz | Součet zůstatků aktivních účtů a hodnoty investic. Účet bez doplněného zůstatku se nepočítá a app to řekne |
| FIN-16 | Sledování peněz jde vypnout | V průvodci nebo v Nastavení → Peníze. Zmizí moduly Finance a Cíle, jejich karty na Dnes, útrata v Týdnu a Deníku, záložky peněz v Nastavení, Ctrl+N a částky v připomenutích. Data zůstanou (`settings.finance_hidden`) |
| FIN-17 | Potvrzení připsané výplaty | Pravidelný příjem připsaný podle plánu se na Dnes 7 dní ptá, jestli sedí. „Sedí“ dotaz schová, „Nesedí, upravit“ otevře pohyb. Změněná částka je také odpověď. Příjem posunutý na pozdější den je nejbližší výplata pro CALC-14 |
| FIN-19 | Vratka: peníze zpátky za něco koupeného | Zaškrtnutí u výdaje. Vrátí peníze na účet a sníží výdaje kategorie, týdne a měsíce v den, kdy přišla, i pod nulu (CALC-07, CALC-09). Den bez utrácení nezkazí (CALC-10). Dnešní útratu sníží jen ve své kategorii a nejvýš na nulu, zbytek se do peněz na den rozpočítá jako každé příchozí peníze (CALC-07, CALC-14). Kdo chce vidět, co stál měsíc nákupu, dá vratce datum nákupu |

## 6. Výpočty a pravidla

Všechny výpočty jsou čisté funkce v `src/lib`, každé pravidlo má vlastní testy. „Dnes“ je vstupní parametr. Datum = lokální kalendářní den, týden = ISO týden (Po–Ne).

**Návyky**

- **CALC-01 Naplánovaný den.** `daily` = každý den. `days` = den, jehož den v týdnu je v `days_mask`. `weekly_count` = vyhodnocuje se po týdnech (viz níže). Dny před `start_date` (lokální datum založení) a dny v pozastavení nejsou naplánované.
- **CALC-02 Úspěch a série.** Úspěch = stav `done` nebo `minimum`. U typu počet/čas je `done`, když `value ≥ target_value`, a `minimum`, když `min_value ≤ value < target_value`. Menší hodnota (nebo chybějící `min_value`) není úspěch. Série = počet úspěšných naplánovaných dní v řadě, končící dnes (pokud je dnes úspěch), jinak včera. Stav `rest` sérii nepřeruší ani nezvýší. `rest` jde nastavit pro kterýkoli naplánovaný den, i zpětně (nemoc se neplánuje). Naplánovaný den v minulosti bez záznamu = `missed`. Dnešek bez záznamu = `pending` a nepočítá se.
- **CALC-03 Nikdy dvakrát.** Jeden `missed` sérii nepřeruší, jen ji nezvýší a návyk je ve stavu `at_risk`, dokud nepřijde další úspěch. Dva naplánované dny `missed` za sebou (nepočítají se `rest` a nenaplánované dny mezi nimi) = série 0. Příklad: ✓ ✓ ✗ ✓ = série 3, ✓ ✓ ✗ ✗ = série 0. `at_risk` platí jen při sérii větší než 0.
- **CALC-04 Konzistence.** Úspěšné naplánované dny ÷ naplánované dny v období do včerejška včetně (dnes jen když už je úspěch) × 100, zaokrouhleno na celá %. Dny `rest` se nepočítají do jmenovatele. 0 naplánovaných dní = „–“. „X× týdně“ se počítá po týdnech: naplánováno = cíl týdne, splněno = úspěchy nejvýš do cíle. Týden patří do období, ve kterém končí. Běžící nebo neúplný týden se počítá, jen když je splněný. V trendu po dnech tyto návyky nejsou.
- **weekly\_count.** Týden je úspěšný, když má ≥ `weekly_target` úspěchů. Série a CALC-03 se počítají v týdnech, probíhající týden je `pending`. Konzistence týdne = min(úspěchy, cíl) ÷ cíl. Neúplný týden (týden založení, týden s pauzou) se počítá jen, když je splněný; nesplněný není `missed`. Se součtem za týden (HAB-12, `per_week`) se místo úspěchů sčítají hodnoty a cílem je `target_value`; ve statistikách váží celý týden jako jedna splněná věc.
- **CALC-05 Fáze.** Návyk je `building`, dokud neplatí zároveň: od `start_date` uplynulo ≥ 66 dní a konzistence za posledních 66 dní je ≥ 80 %. Pak je `established`. U `weekly_count` místo toho: od `start_date` uplynulo ≥ 9 celých ISO týdnů a průměrná konzistence týdne za posledních 9 celých týdnů je ≥ 80 %. Přechod je jednosměrný, proto se uloží do `habits.phase` ve chvíli, kdy podmínka poprvé platí.
- **CALC-06 Limit budování.** Aktivních (ne pozastavených, ne archivovaných) návyků ve fázi `building` může být max 3. Vytvoření, obnovení nebo zrušení pozastavení 4. je zablokované. Automatický návyk HAB-10 se do limitu nepočítá a jde vždy obnovit i zrušit jeho pozastavení.

**Finance** (všechny částky v haléřích)

- **CALC-07 Denní limit.** `B` = celkový měsíční rozpočet (`settings.monthly_budget`). `S` = všechny výdaje tohoto měsíce s datem před dneškem, včetně opakovaných plateb. `P` = Σ cíle max(plán, vklady tento měsíc) + Σ investice max(plán, vklady tento měsíc) + `U`. Plán spořicího cíle = příspěvek CALC-08, pozastavený, splněný a archivovaný cíl má plán 0. Plán investice = měsíční vklad, archivovaná má 0. Vklady tohoto měsíce se počítají vždy, zaplacený vklad tedy zůstává rezervovaný a vklad nad plán limit sníží. `U` = opakované výdaje, které tento měsíc ještě nemají běh a mají datum > dnes (a tento měsíc ≥ první měsíc platby), + vygenerované výdaje tohoto měsíce s datem ≥ dnes. `D` = zbývající dny měsíce včetně dneška. Denní dávka `A = max(0, floor((B − S − P) / D))`. Zobrazená hodnota = `A − dnešní výdaje` (může být záporná), dnešní výdaje jsou bez vygenerovaných plateb. Když `B` není nastavený nebo je 0, výpočet se neprovádí (DNE-03). Limity kategorií do výpočtu nevstupují, slouží jen pro FIN-04. Příjmy do výpočtu nevstupují. Transakce s datem v budoucnu se započítají až v jejich den. Příklad: B = 7 000 Kč, S = 5 900 Kč (z toho 2 000 Kč v kategorii bez limitu), P = 0, D = 11 → A = 100 Kč. Dnes utraceno 40 Kč → zobrazí 60 Kč.
- **CALC-08 Měsíční příspěvek spořicího cíle.** `M` = počet měsíců od aktuálního do měsíce termínu včetně, min. 1. Příspěvek = `ceil((target − saved) / M)`, kde `saved` = součet vkladů před tímto měsícem. Když `saved ≥ target`, nastaví se `achieved_at` a příspěvek je 0. Prošlý termín bez splnění = stav „po termínu“, M = 1.
- **CALC-09 Limitový cíl.** Progress = výdaje kategorie v měsíci ÷ limit cíle. Měsíc je splněný, když výdaje ≤ limit. Vyhodnocuje se po skončení měsíce.
- **CALC-10 Den bez utrácení.** Den bez jediného výdaje, nepočítají se transakce vytvořené z opakovaných plateb. Stav automatického návyku se vždy počítá z transakcí, neukládá se do `habit_logs` (zpětně zapsaný výdaj tak změní i minulé dny). Minulý den = `done` nebo `missed`, dnes = `pending`. Návykový cíl je splněný, když počet takových dní v měsíci ≥ `target_days`.
- **CALC-11 Opakované platby.** Generování je idempotentní: unikátní dvojice (`recurring_id`, měsíc). Doplní se všechny měsíce od `first_month` do aktuálního, v aktuálním jen když datum platby ≤ dnes. Den v měsíci 29–31 v kratším měsíci = poslední den měsíce. `first_month` je první měsíc, jehož datum platby je při založení ≥ dnes, určí se jednou a nemění se. Úprava platby platí jen pro další běhy, před úpravou nebo archivací se doplní vynechané měsíce. Transakce a běh se zapíší jedním příkazem s triggerem.
- **CALC-13 Zůstatek účtu.** Počáteční stav + příjmy − výdaje + převody na účet − převody z účtu − vklady do investic z účtu, vše s datem ≤ dnes. Bez počátečního stavu (`null`) je zůstatek neznámý, ne 0. Oprava zůstatku přepočítá počáteční stav tak, aby dnešní zůstatek vyšel na zadanou částku.

**Systém**

- **CALC-12 Obsah check-inu.** Vstup: dnešek, druh (ranní / večerní), data. Výstup: titulek a text notifikace. Ranní: počet dnešních naplánovaných návyků a peníze na dnešek (CALC-14, bez zůstatků a stropu nebo s FIN-16 se vynechají). Večerní: názvy dnešních naplánovaných návyků bez záznamu a dnešní útrata celkem. Kdo má aspoň jeden zápis v deníku a dnešní mu chybí, dostane výzvu k zápisu (DEN-01), text zápisu ani nálada se v notifikaci neukážou. V neděli bez vyplněného review navíc výzva k review (REV-01). Zamčená app (NFR-06) pošle jen výzvu k odemčení, bez údajů. Když jsou všechny návyky zapsané, večerní text jen shrne den. Automatický návyk HAB-10 se do počtu ani do seznamu nepočítá (nejde zapsat). Funkce je čistá v `src/lib`, časovač a odeslání notifikace jsou mimo ni.
- **CALC-14 Peníze na den.** `M` = součet dnešních zůstatků účtů „na běžné utrácení“ (`accounts.everyday`) bez dnešní ruční útraty. `N` = den nejbližšího opakovaného příjmu na takový účet po dnešku, bez něj první den dalšího měsíce. `U` = výdaje z těchto účtů po dnešku a před `N`, opakované i zapsané dopředu. `G` = peníze odložené v cílech na těchto účtech a zbylé příspěvky cílů a investic na tento měsíc (čekají, když výplata ještě tento měsíc přijde). `D` = dny od dneška do dne před `N`, nejméně 1. Na den = `floor((M − U − G) / D)`, zbývá dnes = na den − dnešní ruční útrata. Měsíční strop (CALC-07) je dobrovolný: platí menší z obou čísel, „nevychází do výplaty“ má ale přednost.

## 7. Datový model

SQLite, jeden soubor `life-os.db` v Tauri app config dir (NFR-03). Vývojová a reálná verze mají různý identifier, a tedy různou složku (PUB-03). Každá tabulka má `id INTEGER PRIMARY KEY` a `created_at`. Částky jsou `INTEGER` v haléřích, data `TEXT` ve formátu `YYYY-MM-DD`.

| Tabulka | Sloupce | Poznámka |
| --- | --- | --- |
| habits | name, start\_date, icon, identity, type (`check` / `count` / `duration`), target\_value, unit, frequency (`daily` / `days` / `weekly_count`), days\_mask, weekly\_target, anchor, min\_version, min\_value, at\_most (HAB-11), per\_week (HAB-12), auto\_rule (`null` / `no_spend`, od fáze 5), phase (`building` / `established`), archived\_at | days\_mask = bitová maska Po–Ne. phase se mění jen podle CALC-05 |
| habit\_pauses | habit\_id, start\_date, end\_date | Pro CALC-01, end\_date null = stále pozastaveno |
| habit\_logs | habit\_id, date, value, status (`done` / `minimum` / `missed` / `rest`), note | UNIQUE(habit\_id, date). Automatický návyk sem nezapisuje (CALC-10) |
| daily\_tasks | date, title (1–80 znaků), done, position (1–3) | UNIQUE(date, position) = max 3 na date přímo v DB |
| weekly\_reviews | week\_start, went\_well, went\_badly, change\_next | UNIQUE(week\_start) |
| categories | name, icon, color, kind (`expense` / `income`), monthly\_budget, archived\_at | monthly\_budget 0 = bez limitu, u `income` vždy 0 |
| transactions | date, amount, category\_id, note, recurring\_id (od fáze 4, FIN-05), account\_id | amount > 0. Typ (příjem / výdaj) se neukládá, je to `kind` kategorie (JOIN) |
| recurring | name, amount, category\_id, day\_of\_month, first\_month (`YYYY-MM`), account\_id, archived\_at | Smazat jde jen platba bez transakcí (SYS-05) |
| recurring\_runs | recurring\_id, month (`YYYY-MM`), transaction\_id | UNIQUE(recurring\_id, month), CALC-11 |
| goals | type (`saving` / `limit` / `no_spend`), name, icon, target\_amount, target\_days, category\_id, deadline, priority, paused\_at, achieved\_at, archived\_at | Pole podle typu, viz FIN-06 |
| goal\_deposits | goal\_id, date, amount, account\_id (kde peníze leží) | Jen pro `saving` |
| investments | name, icon, base\_value, base\_deposit\_id, monthly\_deposit, archived\_at | Hodnota = base\_value + vklady s id > base\_deposit\_id |
| investment\_deposits | investment\_id, date, amount, account\_id | Id se nepoužije znovu (AUTOINCREMENT). account\_id null = peníze nešly z účtu v app |
| accounts | name, icon, everyday (CALC-14), opening\_balance, archived\_at | opening\_balance null = zůstatek ještě nedoplněný. Název je mezi aktivními jedinečný |
| transfers | date, amount, from\_account\_id, to\_account\_id, note | amount > 0, účty různé |
| journal\_entries | date, text, mood, energy | PRIMARY KEY(date), mood a energy 1–5 nebo NULL |
| events | title, date, start\_time, end\_time, repeat, until, skips | start\_time null = celý den, konec před začátkem = další den, until jen s opakováním. Opakovaná událost je jeden řádek, dny počítá `src/lib/planner.ts`. skips = vyjmuté dny |
| settings | key, value | onboarding\_started, onboarding\_done, monthly\_budget (haléře), pin\_hash, checkin\_morning a checkin\_evening (`HH:MM`, chybí = 07:30 / 21:00, prázdné = vypnuto), checkin\_sent\_morning a checkin\_sent\_evening (datum odeslání), checkin\_journal (chybí = vypnuto) a checkin\_sent\_journal, today\_cards (JSON: karta, sloupec, zobrazená), start\_screen (modul), week\_first\_day (1 nebo 7, jen kalendář), planner\_view (month nebo week), reminded\_until, update\_waiting, update\_notified, news\_seen a další |

## 8. UI a design

**Navigace:** levý sidebar s moduly Dnes, Kalendář, Návyky, Finance (pod nimi jako větev Cíle), Týden, Deník, Nastavení. Layout je navržený pro okno od 1024 × 680 px, ale okno minimální velikost nevynucuje: tiling na Hyprlandu by jinak obsah roztáhl a rozmazal. Menší okno nesmí rozbít layout.

| Obrazovka | Obsah |
| --- | --- |
| Dnes | DNE-01 až DNE-06 a DEN-01 v mřížce karet |
| Návyky | Měsíční matice (HAB-03), nahoře konzistence měsíce v kroužku a trend, vpravo top návyky. Tlačítko „Přidat návyk“ |
| Finance | Celkem peněz a účty (FIN-13, FIN-15), rozpočet po kategoriích (FIN-04), měsíční přehled (FIN-09), seznam transakcí (FIN-02) |
| Cíle | Přehled financí (FIN-11), karty cílů seřazené podle priority, progress kruh, příspěvek měsíce, tlačítko vkladu, investice (FIN-12) |
| Review | Aktuální týdenní review + historie |
| Deník | Vlevo zapsané dny a hledání, vpravo vybraný den (DEN-01, DEN-02) |
| Nastavení | Celkový rozpočet, kategorie, opakované platby, check-iny a autostart, archiv, záloha, PIN |

**Design tokeny**

| Token | Hodnota |
| --- | --- |
| bg | #090B0E |
| surface (neprůhledný: matice, tooltipy) | #14171C |
| border | bílá 10 % |
| text | #F4F5F7 |
| text-muted | #B3B7C0 |
| success (splnil, v limitu) | #34D27B |
| warning (minimum, 80–100 %, v ohrožení) | #F7B23B |
| danger (vynechal, přes limit) | #FF9D97 |
| radius | 6 px buňky, 10 px tlačítka a pole, 20 px panely |
| font | Inter přibalený v app (žádné Google Fonts, NFR-02), čísla `tabular-nums` |

Hlavní číslo na Dnes má 60 px, ostatní velká čísla 32–48 px.

**Sklo a světlo**

- Windows: okno má vlastní skleněnou lištu a je průhledné, systém rozostří, co je za ním (`docs/plans/UI-okno-windows.md`). Linux má okno neprůhledné a bez vlastní lišty.
- Obsah leží na panelech z matného skla. Sklo nikdy není ve skle. Matice návyků je neprůhledná, protože pod sloupcem názvů projíždějí dny.
- Za sklem je jedno světlo: slunce, v noci měsíc. Poloha a barva se řídí hodinou (`src/lib/ambient.ts`). Jiné pozadí ani obrázky appka nemá.
- Matnost je namalovaná gradientem, ne přes `backdrop-filter`: WebKitGTK ho bez DMABUF nekreslí.
- Kontrast textu na nejsvětlejším místě skla je aspoň 4,5 : 1 v každé denní době.

**Pohyb**

- Jen jako odpověď na akci: 120–280 ms, grafy a čísla do 600 ms, `ease-out`. Žádná animace neběží sama, appka je celý den v liště.
- Panel se objeví posunem o 8 px, fajfka se nakreslí, částka se dopočítá, pruhy a kroužky dorostou.
- Vypne se s `prefers-reduced-motion`, sklo s `prefers-reduced-transparency`.
- Akce v řádku (Upravit, Smazat…) se ukážou při najetí myší nebo fokusu z klávesnice, na dotyku pořád.

**Klávesové zkratky**

| Zkratka | Akce |
| --- | --- |
| Ctrl+N | Nová transakce (FIN-01) |
| Ctrl+Shift+N | Nový návyk |
| Ctrl+1 až Ctrl+7 | Přepnutí modulu |
| Ctrl+8 | Kalendář. Přibyl později, staré zkratky se nemění |
| Esc | Zavřít dialog |

## 9. Nefunkční požadavky a tech stack

| ID | Požadavek |
| --- | --- |
| NFR-01 | Windows 10/11 a Linux (Arch / Omarchy, Hyprland, Wayland). Stejné chování na obou |
| NFR-02 | Offline. Žádná síťová volání, žádná telemetrie. Dvě výjimky: kontrola a stažení nové verze z GitHubu (SYS-04), jde vypnout, a stažení kalendáře z adresy, kterou uživatel sám přidal (KAL-02). Bez přidaného kalendáře se nic nestahuje |
| NFR-03 | Data jen v Tauri app config dir, kam DB ukládá tauri-plugin-sql (Linux `~/.config/<identifier>`, Windows `%APPDATA%\<identifier>`), žádné cesty natvrdo |
| NFR-04 | Start aplikace do 2 s, zápis transakce nebo návyku do 5 s od otevření formuláře |
| NFR-05 | Záloha: Nastavení → Exportovat zálohu (`VACUUM INTO` do zvolené složky, ne kopie otevřeného souboru) a Obnovit ze zálohy. Obnova soubor nejdřív zkontroluje, data vymění až při restartu, původní DB nechá vedle a zachová současný PIN. Navíc si appka jednou denně sama udělá zálohu do složky `auto-backup` vedle databáze a nechá posledních 7 |
| NFR-06 | Volitelný PIN zámek při spuštění. Ukládá se jen hash PINu (Argon2 nebo bcrypt) v settings, nikdy plain text. 4–12 číslic, změna a vypnutí chtějí současný PIN. PIN je zámek obrazovky, ne šifrování. DB se nešifruje (kap. 2) |
| NFR-07 | Veškeré SQL parametrizované, vstupy validované na hranici UI → DB |
| NFR-08 | Ovládatelné klávesnicí, viditelný fokus |
| NFR-09 | Texty UI jsou jen v `src/i18n/` (`en.ts` je základ, `cs.ts`, `sk.ts`, `pl.ts` musí mít stejný tvar), žádné texty natvrdo v komponentách. Jazyk a měna (EUR, CZK, PLN) se při prvním spuštění předvyplní podle systému, jiný jazyk = angličtina a EUR. Vybírají se v průvodci a v Nastavení → Systém. Čísla, částky a data formátuje `Intl` podle jazyka. Změna měny změní jen symbol, částky ne. Výchozí kategorie a účty se přeloží jen při prvním spuštění a v průvodci, názvy od uživatele nikdy. DB používaná před 1.2 zůstane česky v CZK. Instalátor na Windows je ve stejných jazycích podle systému |
| SYS-01 | Běh v systémové liště (tray). Zavření okna app skryje do lišty, nekončí ji. Menu lišty: Otevřít, Nový výdaj (od fáze 2, s FIN-01), Ukončit. Časovač check-inů (HAB-07, fáze 5) běží, i když je okno skryté |
| SYS-02 | Spuštění po přihlášení (autostart), zapíná se v ONB-05 nebo v Nastavení. Po spuštění se otevře Dnes. Zdroj pravdy je OS, stav se neukládá do settings |
| SYS-03 | Běží jen jedna instance. Druhé spuštění ukáže okno první instance a skončí (tauri-plugin-sql nemá busy_timeout, dva procesy nad jednou DB by dostaly `SQLITE_BUSY`) |
| SYS-04 | Aktualizace: appka se nejvýš jednou denně zeptá GitHubu na novou verzi (jde vypnout v Nastavení → Systém, tam je i ruční kontrola). Nainstaluje ji až po kliknutí, předtím uloží zálohu do složky s daty. Bez zálohy nebo s neplatným podpisem se nic nezmění. Nepovedená automatická kontrola mlčí. Na Linuxu se sám vymění jen AppImage, jinak appka pošle na GitHub |
| SYS-05 | Smazat jde všechno, co uživatel založí. Appka se vždy zeptá a řekne, co zmizí spolu s tím: návyk se zapsanými dny, cíl a investice s vklady. Opakovaná platba jde smazat, dokud z ní nevznikla transakce, účet, dokud ho nic nepoužívá (poslední aktivní nikdy), kategorie podle FIN-03. Jinak appka řekne proč a zůstává archiv |
| SYS-06 | Okno s novou verzí a „co je nového“ | Nová verze se ukáže v rohu každé obrazovky. Kontroluje se i ze skryté appky, a když okno není aktivní, přijde jednou za verzi systémové upozornění. Čekající verze se po restartu nabídne znovu. Po aktualizaci se jednou ukáže, co je nového, novému uživateli ne |
| SYS-07 | Vrátit změnu v kalendáři | Přesun, úprava a smazání události nebo úkolu jdou 10 sekund vrátit tlačítkem nebo Ctrl+Z. Úkol se nevrátí na den, který se mezitím zaplnil, a appka to řekne |
| NAS-01 | Nastavení po částech: Obecné, Dnes, Peníze, Kalendář, Data a zabezpečení | Bez sledování peněz (FIN-16) zůstane v Penězích jen vypínač |
| NAS-02 | Karty na Dnes, obrazovka po spuštění, připomínka deníku | Každou kartu jde skrýt a posunout i do druhého sloupce, z klávesnice i myší. Obrazovka po spuštění je výchozí Dnes; klik na připomínku otevře vždy Dnes. Připomínka deníku má vlastní čas, výchozí je vypnutá, nepřijde, když už je dnes zapsáno, a večerní check-in pak na deník neupozorňuje |

**Tech stack**

| Vrstva | Technologie |
| --- | --- |
| Desktop | Tauri 2 |
| UI | React + TypeScript (strict) + Tailwind |
| Grafy | Recharts |
| Data | SQLite přes tauri-plugin-sql, SQL migrace |
| Lišta | Tray ikona z jádra Tauri 2 (feature `tray-icon`) |
| Jedna instance | tauri-plugin-single-instance (SYS-03) |
| Notifikace | tauri-plugin-notification, jen okamžité odeslání. Na desktopu plánování neumí, čas hlídá vlastní časovač v app |
| Autostart | tauri-plugin-autostart (nová závislost, zdůvodnit v plánu fáze 1) |
| Výběr souboru | tauri-plugin-dialog (záloha, NFR-05) |
| Aktualizace | tauri-plugin-updater (SYS-04), volá ho jen Rust, CSP zůstává zavřené |
| PIN | argon2 (NFR-06) |
| Testy | Vitest (TS), cargo test (Rust) |
| Kvalita | ESLint, Prettier, clippy, rustfmt |
| CI | GitHub Actions: lint + testy na každém PR, build pro Windows a Linux přes tauri-action při vydání |

**Známé problémy platformy:** na Hyprlandu / Waylandu může WebKit vykreslit prázdné okno. První krok je spustit s `WEBKIT_DISABLE_DMABUF_RENDERER=1`. Windows instalátor se staví na Windows runneru v CI, ne křížově z Linuxu. Na Hyprlandu potřebuje tray ikona bar s modulem tray (Waybar) a notifikace běžící notifikační daemon (např. mako). Autostart na Linuxu zapisuje XDG `.desktop` soubor do `~/.config/autostart`. Ten Hyprland sám nespouští, funguje jen když session XDG autostart podporuje (např. přes uwsm). Ověřit ve fázi 1, jinak zdokumentovat `exec-once` v README.

## 10. Fáze implementace a výchozí data

Každá fáze končí spustitelnou verzí, zelenými testy a tagem verze.

| Fáze | Verze | Obsah (ID) |
| --- | --- | --- |
| 1 Kostra | 0.1.0 | Tauri + React projekt, sidebar, design tokeny, SQLite + migrační systém, tabulka settings, CI s lintem a testy, NFR-09, SYS-01 (bez Nového výdaje a časovače), SYS-02, SYS-03, PUB-01 až PUB-03. Plán: `docs/plans/F1-kostra.md` |
| 2 Finance základ | 0.2.0 | FIN-01 až FIN-04, výchozí kategorie, PUB-04 (transakce a kategorie), SYS-01 Nový výdaj. Plán: `docs/plans/F2-finance.md` |
| 3 Návyky | 0.3.0 | HAB-01 až HAB-06, HAB-09, CALC-01 až CALC-06. Plán: `docs/plans/F3-navyky.md` |
| 4 Finance a cíle | 0.4.0 | FIN-05 až FIN-12, CALC-07 až CALC-11. Plán: `docs/plans/F4-finance-cile.md` |
| 5 Dnes | 0.5.0 | ONB-01 až ONB-05, DNE-01 až DNE-06, HAB-07, HAB-10, CALC-12 |
| 6 Dokončení | 1.0.0 | HAB-08, REV-01 až REV-03, NFR-05, NFR-06, release build Windows + Linux. Plán: `docs/plans/F6-dokonceni.md` |
| Účty a aktualizace | 1.1.0 | FIN-13 až FIN-15, CALC-13, SYS-04. Plány: `docs/plans/FIN-13-ucty.md`, `docs/plans/SYS-04-aktualizace.md` |
| Jazyky a měny | 1.2.0 | NFR-09. Plán: `docs/plans/NFR-09-jazyky.md` |
| Deník | 1.3.0 | DEN-01 až DEN-03. Plán: `docs/plans/DEN-01-denik.md` |
| Kalendář, mazání, úvod | 1.4.0 | KAL-01, KAL-02, SYS-05, ONB-06, ONB-07. Plány: `docs/plans/KAL-01-kalendar.md`, `docs/plans/SYS-05-mazani-a-uvod.md` |
| Peníze do výplaty | 1.5.0 | CALC-14, FIN-16, UX-01. Plán: `docs/plans/UX-01-penize-do-vyplaty.md` |
| Týdenní součet a výplata | 1.6.0 | HAB-12, FIN-17. Plán: `docs/plans/HAB-12-tydenni-soucet.md` |
| Daypane | 1.7.0 | PUB-06, FIN-19, NAS-01, NAS-02. Plán: `docs/plans/V2-prehled-zivota.md` |
| Kalendář | 1.8.0 | KAL-03 až KAL-05. Plán: `docs/plans/V2-prehled-zivota.md` |
| Drobnosti | 1.8.1 | KAL-06, HAB-13, SYS-06, SYS-07. Plán: `docs/plans/SYS-06-drobnosti.md` |
| Cíle na účtech | po 2.0.0 | Druhá část plánu `docs/plans/FIN-13-ucty.md` |

**Výchozí kategorie** (limit nastaví uživatel v ONB-02):

- Výdaje: Jídlo, Jídlo venku, Doprava, Auto a motorka, Sport a gym, Škola, Zábava, Předplatné, Oblečení, Ostatní, Bydlení, Zdraví.
- Příjmy: Práce / zakázky, Ostatní příjmy.

**Šablony návyků** (HAB-09)

| Šablona | Typ | Frekvence | Minimální verze (min\_value) |
| --- | --- | --- | --- |
| Spánek do 23:00 | ano/ne | denně | do 23:30 |
| Trénink | čas, 45 min | 4× týdně | 10 minut pohybu (10) |
| Učení | čas, 90 min | Po–Čt | 15 minut (15) |
| Čtení | počet, 10 stran | denně | 1 strana (1) |
| Pitný režim | počet, 8 sklenic | denně | 4 sklenice (4) |
| Den bez utrácení | automatický (HAB-10) | denně | – |

## 11. Build in public

Repo je veřejné od prvního commitu. Veřejný je kód a postup, nikdy vlastníkova data.

| ID | Požadavek | Akceptační kritérium |
| --- | --- | --- |
| PUB-01 | Veřejný GitHub repozitář s licencí MIT a README | README: co app dělá, screenshot, jak ji spustit na Windows a Linuxu |
| PUB-02 | Do repa se nikdy nedostanou reálná data | `.gitignore` obsahuje `*.db`, `*.db-*` a zálohy. Commity používají GitHub noreply e-mail. Testové fixtures jsou smyšlené |
| PUB-03 | Vývoj odděleně od reálných dat | Výchozí `tauri.conf.json` je vývojový (identifier `io.github.vladc3.lifeos.dev`, „Daypane Dev“), takže `npm run tauri dev` i obyčejný build používají vlastní složku. Reálnou verzi (`io.github.vladc3.lifeos`, „Daypane“) postaví jen `npm run build:release`. Vývoj ani demo data nikdy nesahají na reálnou DB |
| PUB-04 | Demo data pro screenshoty | Příkaz naplní dev DB smyšlenými transakcemi a návyky (návyky od fáze 3). Screenshoty v README a příspěvcích jsou jen z demo dat |
| PUB-05 | Příspěvek o postupu za každou fázi | Při tagu verze: release notes z Conventional Commits + krátký příspěvek (co je hotové, co jsem se naučil, screenshot) |
| PUB-06 | Jméno Daypane (do 1.6 Life OS) | Mění se jméno v appce, instalátorech a dokumentaci. Identifier, složka dat, název databáze a repozitář zůstávají. Aktualizace na Windows starou instalaci nahradí, na Linuxu se převezme spouštění po přihlášení, balíček deb nahradí `life-os` |

## 12. Otevřené otázky

Žádné.

Vyřešené ve v1.0: Q6 záloha je jeden příkaz `VACUUM INTO`, transakci nepotřebuje. Obnova vymění soubory při startu, dřív než se DB otevře.

Vyřešené ve v0.9: Q7 Rust každých 30 s pošle událost `checkin-tick`, frontend podle lokálního času a odeslaných dnů rozhodne (CALC-12 v `src/lib`), den zabere podmíněným zápisem a notifikaci ukáže plugin. Klik na notifikaci otevře Dnes.

Vyřešené ve v0.8: Q8 vratka se zapisuje jako příjem, výdaje kategorie se nesníží (od 1.7 jinak, viz FIN-19). Q9 investice jsou účet s ruční hodnotou a měsíčním vkladem (FIN-12).

Vyřešené ve v0.5: Q4 SQL testy ve Vitest proti `node:sqlite` v paměti se stejnými migracemi (plán fáze 1, D1).

Vyřešené ve v0.4: Q1 `rest` jen dopředu (CALC-02), Q2 `min_value` (CALC-02), Q3 fáze u `weekly_count` (CALC-05), Q5 review kdykoli zpětně (REV-01).

## Změny ve verzi 1.8.1

Podle plánu `docs/plans/SYS-06-drobnosti.md`, zadal vlastník 2026-12-25:

- Nové KAL-06, HAB-13, SYS-06 a SYS-07. Migrace 0020 přidává `events.remind` a `habits.remind_at`.
- KAL-01: zítřejší události na Dnes. NFR-05: automatická denní záloha. HAB-07: tlačítko na vyzkoušení upozornění. NFR-08: přehled zkratek v Nastavení → Obecné.
- SYS-04: čekající verze se hledá znovu i po restartu ve stejný den, jinak by do zítřka zmizela.

## Změny ve verzi 1.8

Podle plánu `docs/plans/V2-prehled-zivota.md`:

- KAL-03, KAL-04, KAL-05: vlastní kalendář s úpravami, migrace 0018 a 0019 (`events`). Noční směny, roční opakování a „od tohohle dál“ jsou z nálezů simulovaných uživatelů.
- DNE-01: nedodělaný úkol už po 14 dnech nezmizí a jde odškrtnout nebo smazat jednotlivě. Našel simulovaný uživatel.
- NAS-02: první den týdne, jen pro kalendář.

## Změny ve verzi 1.7

- PUB-06: appka se jmenuje Daypane.
- Cíle jsou v navigaci větev Financí, protože jsou finanční. Ctrl+4 zůstává. Zadal vlastník 2026-12-24.
- NAS-01, NAS-02: nastavení po částech, volba karet na Dnes, obrazovka po spuštění, zvláštní připomínka deníku. První den týdne se vrátí s kalendářem v 1.8, protože týden od pondělí je i v sériích a v uložených týdnech.
- FIN-19: vratka snižuje výdaje své kategorie, mění rozhodnutí Q8. Migrace 0017 přidává do `transactions` sloupce `refund` a dopočítaný `spent`. Schválil vlastník 2026-12-24.
- DNE-03, DNE-06: peníze na Dnes jsou malá karta pod úkoly, první jsou návyky a deník. Zadal vlastník 2026-12-24.

## Změny ve verzi 1.6

Podle `docs/plans/HAB-12-tydenni-soucet.md` (zbylé nálezy z druhého kola simulovaných uživatelů):

- Nové HAB-12 a FIN-17. Migrace `0016_week_total.sql`, nový klíč `pay_checked` v `settings`.

## Změny ve verzi 1.5

Podle `docs/plans/UX-01-penize-do-vyplaty.md` (nálezy simulovaných uživatelů, pět dokončených reportů):

- Nové CALC-14, FIN-16 a HAB-11. DNE-03 vychází z peněz na účtech do výplaty, CALC-07 je dobrovolný strop.
- DNE-01, DNE-04, ONB-02: úkoly nemizí po jednom dni, připomenutí návyku nevyčítá, průvodce začíná zůstatky.
- HAB-03, CALC-02: volno jde nastavit i zpětně. Návyk s číslem se zapisuje skutečnou hodnotou, i desetinnou, a ukazuje součet týdne a měsíce. Klik na jeho den otevře zápis čísla.
- REV-01: co chci příští týden změnit, je další týden vidět na Dnes.
- Nové výchozí kategorie Bydlení a Zdraví, jen v nové databázi. Migrace `0013_everyday.sql`, `0014_new_defaults.sql` a `0015_at_most.sql`.
- Slova v appce: Týden místo Review, Pohyby místo Transakce, Připomenutí místo Check-in a další, viz část D plánu.

## Změny ve verzi 1.4

Podle plánu `docs/plans/KAL-01-kalendar.md`:

- Nové KAL-01 a KAL-02 (kalendář na Dnes a v Deníku) a druhá výjimka v NFR-02. Schéma databáze se nemění.
- HAB-01, FIN-06, FIN-12: návyky, cíle a investice mají kreslené ikony s výběrem jako kategorie. V aplikaci není žádné emoji. V DB zůstává emoji jen jako označení ikony, neznámé se ukáže jako výchozí ikona (návyk fajfka, cíl terč, investice graf).

Podle plánu `docs/plans/SYS-05-mazani-a-uvod.md`:

- Nové SYS-05 (mazání), ONB-06 a ONB-07 (úvod). Upravené HAB-02, FIN-05, FIN-06, FIN-12 a FIN-13. Migrace `0012_delete.sql`, nový klíč `intro_seen` v `settings`.

## Změny ve verzi 1.3

Podle plánu `docs/plans/DEN-01-denik.md`:

- Nové DEN-01 až DEN-03 (deník, pohled na den, hledání), modul Deník a migrace 0011.
- CALC-12: večerní check-in připomene chybějící zápis tomu, kdo si deník vede.
- Kap. 8: skleněná lišta a průhledné okno ve Windows.
- Zkratky modulů jdou do Ctrl+7, Nastavení se posunulo z Ctrl+6 na Ctrl+7.

## Změny ve verzi 1.2

Podle plánu `docs/plans/NFR-09-jazyky.md`:

- NFR-09: angličtina jako základ, čeština, slovenština, polština; měny EUR, CZK, PLN.
- ONB-01: nový první krok průvodce, jazyk a měna.
- SYS-01: popisky menu v liště posílá frontend, výjimka z NFR-09 skončila.
- PUB-04: `npm run demo` plní anglická data v eurech, `npm run demo -- cs` česká.

## Změny ve verzi 1.1

Nový SYS-04 (aktualizace z appky) a výjimka z NFR-02, plán `docs/plans/SYS-04-aktualizace.md`. Nové klíče v `settings`: `update_check` (`0` = vypnuto) a `update_checked_on`.

FIN-03: kategorie mají kreslené ikony místo emoji (tvary Lucide, licence ISC, zkopírované do `src/lib/categoryIcons.ts`). Ve výběrových seznamech je jen název.

Nové FIN-13 až FIN-15 a CALC-13 (účty, převody, celkem peněz), plán `docs/plans/FIN-13-ucty.md`. Upravené FIN-01, 02, 05, 09 a 12. CALC-07 a CALC-10 se nemění.

Podle `docs/plans/UI-sklo.md`: kap. 8 má nové tokeny, sklo, světlo podle hodiny a pravidla pohybu. DNE-03 ukazuje i rozdělení rozpočtu a výdaje za 7 dní, DNE-02 posledních 7 dní návyku. Výpočty se nemění.

## Změny ve verzi 1.0

Podle plánu fáze 6 (`docs/plans/F6-dokonceni.md`, G1–G11):

- Q6 vyřešená (G5, G6). NFR-05 a NFR-06 upřesněné (G6–G8).
- CALC-04 (G1): konzistence návyků „X× týdně“. Statistiky a review počítají i později archivované návyky (G2).
- FIN-03 (G9): kategorii s aktivní opakovanou platbou nebo limitovým cílem nejde archivovat.
- NFR-02 (G10): síť blokuje i CSP, nejen pravidlo v kódu.

## Změny ve verzi 0.9

Podle schváleného plánu fáze 5 (`docs/plans/F5-dnes.md`, E1–E8):

- Q7 vyřešená (E1): Rust tiká, TypeScript rozhodne, okno 2 minuty, max 1 za den díky `checkin_sent_*`.
- ONB-01 (E2, E8): přesná definice prázdné DB, 3 kroky + závěr ONB-05.
- CALC-05, CALC-06, CALC-12 (E3): automatický návyk mimo fázi, limit i obsah check-inu. Check-iny až po průvodci, výzva k review ve fázi 6.
- Kap. 7 (E4): `daily_tasks.position` 1–3 a UNIQUE(date, position).
- Kap. 8 (E5): denní limit je jen na Dnes (DNE-03), Finance kartu nemá.
- DNE-01, DNE-02, DNE-05 (E6, E7): upřesněný přesun úkolů, týdenní návyky na Dnes, výběr hlavního cíle.

## Změny ve verzi 0.8

Podle schváleného plánu fáze 4 (`docs/plans/F4-finance-cile.md`, D1–D8):

- CALC-11 a kap. 7: `recurring.first_month` místo `created_at`, atomický zápis triggerem (Q6 pro CALC-11).
- Nový FIN-12 Investice, kap. 2 a 7 rozšířené, Q9 vyřešená. Q8 vyřešená: vratka je příjem.
- CALC-07: zaplacený vklad zůstává rezervovaný, `P` zahrnuje investice a nadcházející opakované výdaje. Dnešní výdaje jsou bez vygenerovaných plateb.
- FIN-07: splnění ze všech vkladů, jde zrušit. FIN-08: přesná definice volných peněz. FIN-11: přesné kritérium.
- FIN-10 je do fáze 5 ve Finance. FIN-05: generování při načtení obrazovek, spuštění app přibude ve fázi 5.

## Změny ve verzi 0.7

Podle schváleného plánu fáze 3 (`docs/plans/F3-navyky.md`, C1–C6):

- Kap. 7 a CALC-01/05: `habits.start_date` (lokální datum) místo UTC `created_at`. `auto_rule` až s HAB-10.
- HAB-02: změna frekvence přepočítá minulost, cíl ne, typ nejde změnit. HAB-03: cyklus kliku a přesné číslo.
- HAB-05: text místo čísla, když chybí konzistence. weekly\_count: neúplný týden se počítá jen splněný.
- HAB-02: archiv funguje jako pauza. CALC-03: `at_risk` jen při sérii > 0 (dev-team review hotové fáze).

## Změny ve verzi 0.6

Podle schváleného plánu fáze 2 (`docs/plans/F2-finance.md`, B1–B7):

- Kap. 7: `transactions` bez sloupce `type`, typ je `kind` kategorie. `recurring_id` až s FIN-05.
- FIN-03: změna typu kategorie změní i její transakce. FIN-04: co je celkový rozpočet.
- Nový FIN-11 (grafický přehled financí, fáze 4). Nové otázky Q8 (vratky) a Q9 (investice).
- PUB-04 a SYS-01 po fázích, popisky menu v liště zůstávají v Rustu až do angličtiny (výjimka z NFR-09).

## Změny ve verzi 0.5

Podle schváleného plánu fáze 1 (`docs/plans/F1-kostra.md`, A1–A6):

- NFR-03: DB je v app config dir, protože tam ji ukládá tauri-plugin-sql.
- PUB-03: oddělení dev a reálných dat přes identifier místo `life-os-dev.db`.
- SYS-02 bez klíče `settings.autostart`. Nový SYS-03: jedna instance.
- SYS-01 rozdělený po fázích. Nové otázky Q6 (transakce) a Q7 (časovač), Q4 vyřešená.

## Změny ve verzi 0.4

Podle rozhovoru s vlastníkem (proč dřív s aplikacemi přestal, kdy app používá):

- „Problém“ přepsaný na 3 skutečné důvody, proč vlastník aplikace na návyky vzdal, a odpověď na každý z nich.
- HAB-07 je zpět v MVP jako 2 denní check-iny (CALC-12) + SYS-01 lišta + SYS-02 autostart (ONB-05). Lišta a autostart jsou ve fázi 1, protože nesou největší riziko na Hyprlandu.
- CALC-02: `rest` jen dopředu, `minimum` u typu počet/čas podle nového `min_value`.
- CALC-05: pravidlo fáze pro `weekly_count`. REV-01: review jde vyplnit kdykoli zpětně.
- NFR-09: texty UI v jednom souboru kvůli angličtině po 1.0.

## Změny ve verzi 0.3

- CALC-07: místo součtu limitů kategorií se používá jeden celkový měsíční rozpočet. Do `S` se počítají všechny výdaje. Když rozpočet chybí, karta ho nabídne nastavit, místo aby ukazovala 0 Kč.
- NFR-06: jen PIN zámek. SQLCipher je mimo MVP, protože tauri-plugin-sql ho nepodporuje.
- HAB-07: připomínky jsou mimo MVP. Desktopový plugin notifikací neumí plánovat.
- Kategorie dostaly typ výdaj/příjem. CALC-10 se počítá, neukládá. CALC-11 doplní i měsíce, kdy app nebyla spuštěná. Záloha přes `VACUUM INTO`. Font je přibalený v app.
- Fáze 4 je rozdělená na 4 (finance a cíle) a 5 (Dnes).
- Nové: problém a měřítka úspěchu, kap. 11 Build in public, kap. 12 Otevřené otázky.
