# Plán: drobnosti, které se od appky čekají (1.8.1)

Zadání vlastníka 2026-12-25: drobné změny, které lidé čekají v softwaru, co používají: okno s aktualizací, připomínky a podobně. Rozsah vybraný podle zadání a podle nálezů simulovaných uživatelů u 1.8.0.

| ID | Co | Pravidla |
| --- | --- | --- |
| KAL-06 | Připomenutí události | Nic, na začátku, 10 minut, hodinu nebo den předem. Celodenní v 9:00 ten den nebo den předem. Nová událost má 10 minut, stará nic. Po uspání nebo startu přijde i zmeškané, dokud událost nezačala |
| HAB-13 | Návyk s vlastním časem | Nepovinný čas. Přijde jen v den, kdy jde návyk zapsat, a jen když ještě zapsaný není. Zmeškané se neposílá, stejně jako HAB-07 |
| SYS-06 | Okno s aktualizací a „co je nového“ | Vyskočí v rohu. Když okno není vidět, přijde jednou za verzi systémové upozornění. Kontroluje se i ze skryté appky. Po aktualizaci se jednou ukáže, co je nového |
| SYS-07 | Vrátit změnu v kalendáři | Přesun, úprava i smazání události nebo úkolu jdou 10 sekund vrátit tlačítkem nebo Ctrl+Z |
| KAL-01 | Zítřek na Dnes | Karta kalendáře ukáže i zítřejší události |
| NFR-05 | Automatická záloha | Jednou denně, posledních 7, do složky s daty. Obnova stejnou cestou jako u ruční |
| HAB-07 | Vyzkoušet upozornění | Tlačítko v Nastavení → Dnes |
| NFR-08 | Přehled zkratek | Nastavení → Obecné |

Bez nové závislosti a bez nového síťového volání. Migrace 0020 přidá `events.remind` a `habits.remind_at`.

**Vynecháno:** pamatování velikosti okna. Chtělo by novou závislost a chování na Windows tu nejde vyzkoušet.
