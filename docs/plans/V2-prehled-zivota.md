# Plán: od Dnes k přehledu života (1.7.0 až 2.0.0)

Zadání vlastníka 2026-12-24: v jedné appce naplánovat návyky, finance, školu i podnikání, mít vlastní kalendář s úpravami a pak vidět, jak se mi daří. K tomu širší nastavení, vychytávky v každé části a eventuálně burza.

**Stav:** schváleno 2026-12-24. Vlastní události jen v appce (varianta A), propojení s Googlem se vrátí, až se bude ladit kalendář. Burza zatím potvrzená není.

## Verze

| Verze | Co uvidíš |
| --- | --- |
| 1.7.0 | Nové jméno Daypane. Dnes s penězi jako malou kartou. Nastavení po částech. Vratky snižují útratu v kategorii |
| 1.8.0 | Obrazovka Kalendář: měsíc a týden, přidat, přesunout, upravit a smazat |
| 1.9.0 | Osobní průvodce (PER-01) a oblasti života |
| 2.0.0 | Přehled „Jak se mi daří“ po oblastech. Burza, jen když ji schválíš |

## Kalendář (KAL-03 až KAL-05)

| ID | Co | Pravidla |
| --- | --- | --- |
| KAL-03 | Měsíc a týden na vlastní obrazovce | V jednom dni úkoly, vlastní události, události z připojených kalendářů, platby a výplata, termíny cílů |
| KAL-04 | Vlastní události | Název, den, od–do nebo celý den, oblast, opakování denně, týdně nebo měsíčně. Kliknutím na den přidat, tažením přesunout, i z klávesnice |
| KAL-05 | Úkoly na libovolný den | Stejná tabulka i limit 3 na den jako na Dnes. Úkol se v ten den na Dnes objeví sám |

Kam se úpravy ukládají:

| Varianta | Výhoda | Cena |
| --- | --- | --- |
| **A. Do appky** (doporučuju začít tady) | offline, bez přihlášení, data zůstávají v počítači | vlastní události neuvidíš v telefonu. Události z Googlu a Applu jdou jen číst |
| B. I zpátky do Google kalendáře | úpravy vidíš všude | přihlášení ke Googlu, schvalování appky Googlem, nová výjimka ze sítě, víc míst, kde se dá něco pokazit |

A nic nezavírá, B jde přidat po 2.0.

## Oblasti života (OBL-01, OBL-02)

- OBL-01: zdraví, škola, práce a podnikání, peníze, osobní. Jdou přejmenovat a vypnout. Oblast může mít návyk, úkol, událost i cíl, nepovinně.
- OBL-02: přehled za týden a měsíc. U každé oblasti plnění návyků, hotové úkoly, čas v kalendáři a posun cílů, vždy proti minulému období. Žádné souhrnné „skóre života“, protože by nešlo vysvětlit.

## Nastavení (NAS-01, NAS-02)

- NAS-01: záložky Obecné, Dnes, Peníze, Kalendář, Data a zabezpečení. Dnešní záložka Systém je na jednu stránku moc dlouhá.
- NAS-02: co ukazovat na Dnes a v jakém pořadí, první den týdne, obrazovka po spuštění, večerní připomenutí zvlášť pro deník.

## Vychytávky

| Část | Návrh |
| --- | --- |
| Návyky | volno na víc dní naráz (dovolená), poznámka ke dni |
| Peníze | vratky, roční platby, opakování posledního výdaje |
| Cíle | cíl bez peněz, třeba „přečíst 12 knih“ |
| Týden | součty proti minulému týdnu |
| Deník | přehled nálady a energie za měsíc |

## Burza (FIN-18)

- Rozklikávací část ve Financích: vybrané tituly, poslední cena a denní změna. Ve výchozím stavu vypnutá.
- Je to třetí výjimka z NFR-02. Poskytovatel dat by viděl, na které tituly se ptáš, a tvoji IP adresu. Částky, které vlastníš, se nikam neposílají.
- Ceny zdarma bývají zpožděné a poskytovatel je může zrušit. Zdroj a jeho podmínky se musí ověřit, než se začne stavět.

## Postup

Každá verze: PRD, testy napřed, texty ve 4 jazycích, důkaz ve skutečném okně, dva noví simulovaní uživatelé, instalátory v konceptu vydání.
