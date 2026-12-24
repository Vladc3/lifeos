# UX-01: Peníze do výplaty, srozumitelná slova

Stav: hotovo, čeká na sloučení. Zadání (24. 12. 2026): projít logiku appky očima různých lidí a předělat ji i názvy.
Implementace je předem povolená, sloučení a vydání dělá uživatel.

## Z čeho plán vychází

Osm simulovaných uživatelů začalo používat appku naslepo, pět z nich to dokončilo, každý několik týdnů posunutého času.
Jsou to agenti, ne skuteční lidé: ukazují rozpory a nejasnosti, ne poptávku.
Hotových je pět reportů (studentka, máma s hypotékou, člověk s dluhy, sportovec, freelancerka).

| Nález | Kdo |
| --- | --- |
| Velké číslo na Dnes nezná účty ani výplatu a slibuje víc, než člověk má | studentka, máma, dluhy, freelancerka |
| Po překročení ukáže 0 nebo minus, věta nedává smysl a vzorec neplatí | stejní čtyři |
| Dnes a Finance ukazují v den opakované platby jinou útratu | stejní čtyři |
| Vklad do cíle nemá účet, z cíle nejde zaplatit | stejní čtyři |
| Vrácené peníze nesníží kategorii | máma, freelancerka |
| Nehotový úkol po dvou dnech zmizí z Dnes | studentka, máma, dluhy, freelancerka |
| „Nikdy dvakrát… nevynechej“ zní jako výtka, někdy v nesprávný den | všech pět |
| Nezapsaný den se počítá jako nesplněný | dluhy, sportovec |
| Návyk s číslem nejde zapsat číslem (km, cigarety) | dluhy, sportovec |

## Část A: číslo z peněz, které opravdu mám

**CALC-14 Peníze na den.**

- `M` = součet dnešních zůstatků účtů označených „na běžné utrácení“, bez dnešní ruční útraty.
- `N` = den příštího příjmu: nejbližší opakovaný příjem na takový účet po dnešku. Bez něj první den dalšího měsíce.
- `U` = výdaje z těchto účtů po dnešku a před `N`: opakované i ručně zapsané dopředu.
- `G` = zbylé příspěvky cílů a investic na tento měsíc + peníze odložené v cílech na těchto účtech.
- `D` = dny od dneška do dne před `N`, nejméně 1.
- Na den = `floor((M − U − G) / D)`, zbývá dnes = na den − dnešní ruční útrata.

Rozpočet měsíce zůstává jako dobrovolný strop. Když je nastavený, platí menší z obou čísel
a karta řekne, které rozhodlo. Bez jediného vyplněného zůstatku platí jen rozpočet (CALC-07).

**Stavy karty** místo záporného čísla:

| Stav | Text (cs) |
| --- | --- |
| zbývá | „Na dnešek máš 180 Kč“, pod tím „do výplaty 10. 2., 9 dní“ |
| dnes přes | „Dnes o 292 Kč víc. Zítra vychází 158 Kč na den.“ |
| nevychází | „Do výplaty chybí 1 720 Kč“ a seznam plateb, které ještě přijdou |

Vzorec pod kartou je seznam řádků se jmény plateb, jejich součet musí vždy sedět.

## Část B: stejná čísla všude

- Den opakované platby: Dnes, Finance i Deník ukážou stejnou útratu. Na dnešní dávku platba nemá vliv.
- Vklad do cíle se zeptá na účet. Výdaj jde označit „zaplaceno z cíle“.
- Vrácené peníze: přepínač u výdaje, sníží útratu kategorie.
- Minulý měsíc ukazuje svůj rozpočet, ne dnešní.

## Část C: Dnes a návyky

- Nehotové úkoly se nabízejí, dokud je člověk neudělá nebo nesmaže.
- Upozornění na vynechaný návyk jen v den, kdy jde splnit, a ne u pozastaveného.
- Nezapsaný den je „bez záznamu“, ne „nesplněno“. Série se počítá stejně jako dosud.
- Volno jde nastavit i zpětně. Splněný týdenní návyk nesnižuje kruh na Dnes.
- Návyk s číslem přijme skutečnou hodnotu a ukáže součet týdne a měsíce.
- Finance jdou vypnout.

## Část D: slova

| Teď | Nově (cs) |
| --- | --- |
| Dnes můžeš utratit | Na dnešek máš |
| Celkový měsíční rozpočet | Kolik chci měsíčně utratit nejvýš |
| Rezervováno | Ještě odejde |
| Transakce | Pohyby |
| Konzistence | Jak se daří |
| Review | Ohlédnutí |
| Check-in | Připomenutí |
| Identita, Kotva | Proč to dělám, Kdy to udělám |
| Minimální verze | Když je málo času |
| Limitový, Návykový cíl | Utratit méně, Dny bez utrácení |
| splnil, nevyšel | splněno, nevyšlo |

Stejný význam v en, sk a pl, ne doslovný překlad.

## Pořadí

1. A a její slova. 2. B. 3. C. 4. Zbytek D. Každá část test-first a ověřená v okně.
Potom druhé kolo se simulovanými uživateli na nové verzi.

## Co se změnilo proti návrhu

- Přidáno: dotaz před smazáním úkolu, kategorie přes limit a týdenní předsevzetí na Dnes, limit 3 návyků se hlásí hned při otevření formuláře, kategorie Bydlení a Zdraví.
- Nezměněno: vrácené peníze zůstávají příjmem. PRD to tak výslovně rozhodlo (Q8), změna je na uživateli.
- Nezměněno: „zaplaceno z cíle“ a strop minulých měsíců. Peníze uvolní archivace cíle.
- Druhé kolo: dva noví simulovaní uživatelé prošli hotovou verzi (12 a 15 dní). Všechna čísla na den, která ručně přepočítali, seděla. Opraveno podle nich: návyk se stropem (HAB-11), zbylé částky po vypnutí peněz, součty v Týdnu, desetiny v matici, popisky výpočtu.
- Z druhého kola zůstává: upozornění na připsanou výplatu, týdenní cíl v kilometrech, skloňování vlastních jednotek („3 cigaret“), volno na víc dní naráz.

## Mimo rozsah

Dluh jako vlastní typ cíle, roční platby, kalkulačka „můžu si to dovolit“, export. Do návrhu další verze.
