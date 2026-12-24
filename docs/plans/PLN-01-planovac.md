# Plán: Týdenní plánovač (PLN-01 až PLN-03, verze 1.7.0)

Zadání vlastníka: napojit kalendář a mít appku i jako plánovač a přehled života.

**Stav:** čeká na schválení.

## Co uživatel uvidí

| ID | Co | Pravidla |
| --- | --- | --- |
| PLN-01 | Obrazovka Týden dostane nahoře sedm dní vybraného týdne. Do každého jde napsat úkol | Úkol v daný den sám přijde na Dnes. Platí stejný limit 3 úkoly na den (DNE-01). Minulé dny jsou jen ke čtení |
| PLN-02 | U dne je vidět i to, co je dané: události z kalendáře a platby, které ten den odejdou | Jen čtení. Bez připojeného kalendáře jeho řádky chybí. Při vypnutých penězích (FIN-16) chybí platby |
| PLN-03 | Úkol jde přesunout na jiný den | Plný den se nenabízí |

Šipka na další týden se kvůli plánování odemkne na 4 týdny dopředu. Ohlédnutí (REV-01) zůstává jen pro minulé a běžící týdny.

## Varianty

| Varianta | Obsah | Práce | Pro a proti |
| --- | --- | --- | --- |
| **A. Úkol = den** (doporučuju) | dnešní tabulka `daily_tasks` umí i budoucí datum | bez migrace, 1 verze | jednoduché, na nic se nezapomene. Neumí úkol bez data |
| B. A + zásobník „někdy“ | navíc seznam úkolů bez data | migrace a nová tabulka | pojme všechno, ale vzniká seznam, který jen roste |
| C. Úkoly s termínem a prioritou | skoro samostatný správce úkolů | migrace a nová obrazovka | umí toho nejvíc, ale soupeří s hotovými appkami a na Dnes nic nepřidá |

Začít s A. B jde přidat později, kdyby datum u každého úkolu opravdu vadilo.

## Postup

1. PRD: PLN-01 až PLN-03, úprava DNE-01 a REV-01.
2. Testy napřed: `src/db/dailyTasks.test.ts` (budoucí den, limit 3, přesun do plného dne, budoucí úkol se nenabízí jako nedodělaný), `src/lib/weekPlan.test.ts` (složení dne z úkolů, událostí a plateb).
3. Obrazovka Týden, texty ve 4 jazycích.
4. Důkaz v okně: úkol zapsaný na zítra je po posunu data na Dnes, plný den odmítne čtvrtý úkol, vypnuté peníze schovají platby.
5. Dva noví simulovaní uživatelé, než se verze vydá.

## Mimo rozsah

Zápis do cizího kalendáře (KAL-01 jen čte), opakované úkoly (na to jsou návyky), připomenutí na hodinu.
