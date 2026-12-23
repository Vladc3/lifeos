# SYS-05, ONB-06, ONB-07: mazání a úvod pro nové lidi

Zadání uživatele (23. 12. 2026): jde smazat všechno, chybí vysvětlení, nový člověk potřebuje úvod, kde co je a proč.

## SYS-05 Mazání

| Co | Dnes | Nově |
| -- | -- | -- |
| Návyk | jen archiv | smazat i se zapsanými dny a pauzami |
| Cíl, investice | jen archiv, z appky zmizí a nejde vrátit | seznam archivovaných s Obnovit, smazat i s vklady |
| Opakovaná platba | jen archiv | smazat, dokud z ní nevznikla transakce |
| Účet | jen archiv | smazat, dokud ho nic nepoužívá, poslední aktivní nikdy |
| Den v deníku | vymazáním textu a stupňů | tlačítko Smazat |

- Archiv zůstává jako první volba. Mazání se vždy zeptá a řekne, co zmizí s ním. Výchozí tlačítko je Zrušit.
- Platba s historií nejde smazat: její minulé transakce by se změnily na obyčejné výdaje a rozbily CALC-10.
- Účet s historií nejde smazat ze stejného důvodu jako kategorie (FIN-03).
- Smazaná investice vrátí vklady do zůstatku účtu, ze kterého šly (CALC-13). Okno na to upozorní.
- Limitový cíl nejde obnovit do archivované kategorie (F6, G9).
- Migrace `0012_delete.sql`: triggery smažou podřízené řádky v tom samém příkazu, takže pád nenechá půlku.
- Hotová týdenní review se nemaže. Jde kdykoli přepsat (REV-01).

## ONB-06 a ONB-07 Úvod

- **ONB-06** Průvodce má po jazyku krok „Kde co je“: sedm obrazovek a k čemu jsou.
- **ONB-07** Každá obrazovka se při prvním otevření představí: co na ní je a jak začít. „Rozumím“ ji schová natrvalo (`settings.intro_seen`). V Nastavení → Systém jdou úvody ukázat znovu.
- Žádná prohlídka se šipkami přes obrazovku. Text je tam, kde ho člověk potřebuje, a nic neblokuje.

## Ověření

Testy `src/db/remove.test.ts`, průchod skutečným oknem: nový profil od průvodce, mazání každé věci, obnova, zamítnuté mazání, 4 jazyky při 1024×680.
