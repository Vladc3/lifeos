# HAB-12 a FIN-17: týdenní součet a potvrzení výplaty

Stav: hotové, čeká na sloučení. Zdroj: druhé kolo simulovaných uživatelů (AI agenti, ne lidé).

## Proč

- Běžkyně chtěla „25 km týdně“. Appka uměla jen cíl na den a počet dní, takže běh 7,4 km byl nesplněný.
- Výplata se připíše podle plánu, i když ještě nepřišla nebo přišla jiná. Peníze na den pak neplatí a nikdo na to neupozorní.

## Rozhodnutí

| Otázka | Rozhodnutí | Důvod |
| --- | --- | --- |
| Kam uložit týdenní součet | příznak `per_week`, frekvence zůstává `weekly_count` | tabulka se nemusí přestavovat a série v týdnech už fungují |
| Dříve zapsané dny | rozhoduje číslo, ne uložený stav | běhy zapsané pod starým cílem se započítají |
| Váha ve statistikách | týden = jedna věc | jinak by 25 km převážilo všechny ostatní návyky |
| Kdy se ptát na výplatu | 7 dní po připsání, dokud není odpověď | jednou stačí, starší výplata už se většinou řeší ve Finance |
| Výplata se zpozdila | posunout datum pohybu, stane se z něj nejbližší výplata | nepotřebuje nové pole |

## Mimo rozsah

Volno na víc dní naráz, skloňování vlastních jednotek, vratka jako záporný výdaj (čeká na rozhodnutí, Q8 v PRD).
