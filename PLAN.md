# Projektový plán · Klavír na doma

Cieľom prvej verzie je samostatný domáci nácvik z lokálneho súboru. Podklady v klavir/ zostávajú vstupom. Každú etapu uzatvára overiteľný výsledok.

| Etapa | Práca | Kritérium dokončenia |
|---|---|---|
| 1. Dáta | Schéma Piano v1, hudobná kontrola, rozbalenie repetícií, časové indexy | Pôvodné aj negatívne testy, 50 výskytov a 390 úderov valčíka |
| 2. Prehrávač | Lokálne vzorky, hodiny Web Audio, plánovanie hlasov, Canvas, ovládanie | Pruh, zvuk a stlačenie používajú rovnaký čas, pedál má vlastné uvoľnenie |
| 3. Nácvik | Ruky, kroky, slučka, efekty, import a knižnica | Druhý výskyt 19–22 pri 50 %, sprievod ľavou, zmena na 60 % počas hry |
| 4. Prevzatie | Typy, testy, offline build, Chromium a Firefox, snímky a návod | Reprodukovateľné príkazy a výsledky vrátane limitov v README |

Najväčším rizikom je zmena tempa tesne pred hranicou slučky. Plánovať treba aj začiatok ďalšieho kola a pri zmene zrušiť budúce hlasy. Latenciu reproduktora treba overiť na cieľovom zariadení. OCR a export videa ostávajú mimo prvej verzie.

## Stav po stabilizácii

Etapy 1 až 3 sú implementované. V etape 4 prešli automatické kontroly vrátane oboch prehliadačov, súboru z disku a virtuálneho MIDI. [Výsledky a limity merania](docs/VYVOJ.md#výsledky-overenia) obsahujú aj odchýlky od cieľa 60 FPS.

Rozšírenia zahŕňajú osnovu, odhad prstokladu, prestávky medzi kolami, čakanie na MIDI, nahrávanie a porovnanie hry. [Používateľská príručka](docs/README.md) ukazuje ovládanie.

Na cieľovom počítači zostáva overiť fyzický MIDI vstup, posluch pri zmene tempa a pri hranici slučky, latenciu zvuku a plynulosť pri 1080p. Pri ďalšej optimalizácii porovnaj opakované merania na rovnakom úseku.
