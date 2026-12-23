# Plán: Skleněné okno ve Windows (verze 1.3.0)

Zadání vlastníka 2026-12-23: ve Windows hezčí skleněná lišta okna i okno samotné. Větev `feat/UI-okno-windows`.

| Rozhodnutí | Proč |
| --- | --- |
| Lišta je součást appky (`src/features/TitleBar.tsx`): název, minimalizovat, maximalizovat, zavřít až do rohu | Systémová lišta se do skla obarvit nedá |
| Okno je průhledné a Windows rozostří, co je za ním (efekt acrylic) | Umí to systém, bez nové závislosti |
| Podklad okna je z 80 % tmavý, dialog je úplně neprůhledný | Šedý text má i nad bílým oknem kontrast aspoň 4,5 : 1 |
| Jen Windows: `tauri.windows.conf.json`, oprávnění `capabilities/titlebar.json`, `data-os` na `<html>` | Na Hyprlandu lišta není a Linux se nemění |
| Zavření dál jen schová appku do lišty (SYS-01) | Jde stejnou cestou jako systémový křížek |

**Známá omezení:** nabídka rozložení při najetí na maximalizaci (Windows 11) se neukáže, Win+Z a přetažení k okraji fungují dál. Při otevřeném dialogu okno nejde přetáhnout. Na Windows 10 může být přetahování pomalejší.

**Ověřeno na Linuxu** se stejným vzhledem: lišta, tlačítka, zavření do lišty, čitelnost nad bílou i barevnou plochou. **Zbývá na Windows:** rozostření, zakulacené rohy, přetažení, dvojklik na lištu.
