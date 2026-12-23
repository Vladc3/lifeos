# Plán: Matné sklo a dashboard Dnes

**Stav:** implementováno (2026-12-23), zadal vlastník („minimalistic glassmorph, glass animation“) · **Větev:** `feat/ui-glass`

Mění se jen vzhled a pohyb (PRD kap. 8). Výpočty, schéma DB ani závislosti ne.

## Principy a odkud jsou

| Princip | Použití | Zdroj |
| --- | --- | --- |
| Sklo potřebuje za sebou něco, co má smysl vidět | Slunce podle hodiny místo náhodných barevných skvrn | vlastní rozhodnutí |
| Sklo ne na sklo, u hustého obsahu ho ubrat | Jedna vrstva panelů, matice neprůhledná | [Apple HIG: Materials](https://developer.apple.com/design/human-interface-guidelines/materials.md), [poznámky z WWDC25](https://developer.apple.com/forums/thread/791070) |
| Blur sám čitelnost nezaručí | Tmavý podklad panelu, kontrast změřený z obrazovky | [NN/g](https://www.nngroup.com/articles/glassmorphism/), [Axess Lab](https://axesslab.com/?p=5111) |
| Pohyb pod 300 ms, `ease-out`, časté akce skoro nehnout | Tokeny v `src/index.css` | [pravidla podle Emila Kowalského](https://raw.githubusercontent.com/emilkowalski/skills/main/skills/review-animations/STANDARDS.md) |

Zdroje jsou čtené jen ve výtazích z vyhledávače. Videa a reels použité nejsou, nástroj je neumí přehrát.

## Odchylky

- `backdrop-filter` se ve WebKitGTK bez DMABUF nekreslil (hrana slunce zůstala za sklem ostrá). Panel proto maluje stejné slunce rozostřené, přišpendlené k oknu.
- Animace panelu mění `top`, ne `transform`: ten by přišpendlené pozadí uvolnil.
