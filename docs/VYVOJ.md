# Vývoj a testovanie

[Úvod projektu](../README.md) · [Používateľská príručka](README.md) · [Formát skladieb](../klavir/FORMAT.md)

## Príkazy Make

Príkazy spúšťaj v koreňovom priečinku projektu. Na zostavenie potrebuješ Node.js 22.23.4 alebo 24 a npm. Lokálny server používa Python 3. Príkaz `make run PORT=8090` zmení port servera.

| Príkaz | Čo urobí |
|---|---|
| `make help` | Zoznam príkazov |
| `make install` | Čistá inštalácia podľa lockfile |
| `make dev` | Vite s automatickým obnovením na 127.0.0.1, predvolený port 5173 |
| `make build` | Typová kontrola a vytvorenie offline aplikácie |
| `make run` | Lokálny server nad dist/ |
| `make validate` | Overenie súborov .piano.json v priečinku hudba/ |
| `make test` | Jednotkové testy bez prehliadačov |
| `make typecheck` | Samostatná kontrola TypeScriptu |
| `make check` | Testy, typy a produkčný build |
| `make test-audio` | Kontrola klavírnych vzoriek v Klavir.html cez FFmpeg |
| `make test-file` | Priame otvorenie Klavir.html z disku v oboch prehliadačoch cez Playwright bez servera |
| `make test-e2e` | Testy cez lokálny Python Playwright |
| `make test-podman` | Zostavenie a testy vrátane oboch prehliadačov v kontajneri |
| `make guide` | Vygeneruje 16 snímok do [návodu](README.md) cez Chromium a overí simulované MIDI |
| `make release-web` | Zabalí webovú verziu s licenciami do ZIP v `release/` |

### Spustenie bez Make

V koreňovom adresári projektu so zostaveným priečinkom dist stačí Python 3.

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Otvor [lokálny prehrávač](http://127.0.0.1:8080/). Server ukončíš Ctrl+C. Knižnica patrí konkrétnemu prehliadaču, profilu, adrese a portu.

## Kontrola vlastných skladieb

Príkaz `make validate` skontroluje každý súbor s príponou .piano.json priamo v adresári hudba/. Ak v ňom skladby chýbajú, preverí ukážky v klavir/examples/. Vypíše počet zdrojových taktov, počet výskytov po rozbalení repetícií, údery, trvanie a upozornenia z prepisu. Pre iný adresár použi `make validate MUSIC=klavir/examples`. Premenná MUSIC môže ukazovať aj na jeden súbor. Ak niektorý súbor neprejde kontrolou, nástroj dokončí kontrolu ostatných a skončí s chybovým kódom. Samotné upozornenia v poli review sú prípustné.

Kontrola súbory nemení. Obsah hudba/ sa do prenosného HTML nepribaľuje. Skladbu otvor v prehrávači kliknutím na názov alebo ju presuň do okna. Pri opätovnom importe identického obsahu sa obnoví nácvik existujúcej skladby. Súbory s rovnakým názvom a odlišným obsahom sa uchovajú osobitne, aj keď sa líšia len formátovaním JSON.

## Kontrola plynulosti na vlastnom zariadení

1. V **Nastavenia → Plynulosť a zvuk** stlač **Vynulovať**, zavri panel a spusti skladbu.
2. Prehraj aspoň 20 sekúnd, ideálne aj cez hranicu slučky. Pozastav hru a otvor rovnaký panel. Pri položke **Zdroj zvuku** zistíš, či sa podarilo dekódovať klavírne vzorky.
3. **Uložiť výsledky** stiahne lokálny súbor `klavir-meranie.json`. Obsahuje súhrnné počty, časy, rozmery plátna v pixeloch, aktuálnu korekciu obrazu a informácie o zvuku. Názov skladby ani noty doň nevstupujú.

FPS vychádza z intervalov medzi volaniami requestAnimationFrame počas hry. Prestávky, odpočet a presuny sa vynechávajú. Panel počíta intervaly nad 25 ms a prípady, keď audio plánovač musel obnoviť front po prekročení naplánovaného času o viac než 30 ms.

Pri zobrazených rukách sa každý nový tón porovná s prvou snímkou, ktorá podľa časovej osi nasleduje po jeho začiatku. Hranica jednej snímky pri 60 Hz je 16,67 ms. Krátke tóny, ktoré sa skončia medzi snímkami, sa počítajú osobitne. Intervaly cez zmenu rýchlosti či návrat slučky sa pri porovnaní úderov vynechávajú. Tieto údaje popisujú časovanie programu. Fyzickú latenciu displeja, reproduktora ani Bluetooth nevyjadrujú.

## Vývoj a testy

Použi Node.js 22.23.4 alebo 24 s podporou priameho spustenia TypeScriptu. Pri prvej inštalácii potrebuješ sieť alebo naplnenú cache npm.

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run dev
```

Vite pripraví dist/index.html s aktívami a následne tools/standalone.mjs vytvorí prenosný dist/Klavir.html. Varovanie o veľkosti balíka súvisí s vloženým zvukom. Tri závislosti pre zostavenie sú v adresári vendor ako lokálne archívy npm vrátane licencií. Inštalačné skripty závislostí sú v .npmrc vypnuté. Kompilátor časovej osi je v [klavir/starter](../klavir/starter/timeline.ts). Vstupné dáta overuje [schéma Piano v1](../klavir/piano.schema.json). [Projektový plán](../PLAN.md) opisuje fázy a kritériá.

### Prehliadače cez Podman

Na počítači s funkčným rootless Podmanom spusti `make test-podman`. Vytvorí lokálny obraz `localhost/klavirista-tests:local`. Zostavenie obrazu potrebuje prístup k registrom, pri behu prehliadačov je vonkajšia sieť vypnutá. Server aj prehliadače bežia v tom istom kontajneri. Snímky sa ukladajú do priečinka screenshots/ v projekte. Podman použije privátny SELinux štítok pre tento priečinok. Hostiteľ nepotrebuje Node ani nainštalované prehliadače.

### Prehliadače lokálne

Pre testy v prehliadačoch použi Python s Playwrightom. Inštalácia prehliadačov vyžaduje sieť, samotný test používa lokálny server.

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install playwright==1.58.0
python3 -m playwright install chromium firefox
make test-file
npm run test:e2e
```

Parameter `?scene` skryje spodný panel na porovnanie s predlohou. Test vytvorí snímky v screenshots/ a spočíta intervaly medzi snímkami dlhšie ako 25 ms.

## Výsledky overenia

Všetkých 79 jednotkových testov používa iba dáta z repozitára alebo krátke príklady vytvorené v testoch. Prešli aj typy, produkčný build, kontrola oboch príkladov a všetkých 30 zvukových vzoriek. Valčík svetlušiek obsahuje 26 taktov, 50 výskytov a 390 úderov. Technická ukážka trvá 12 sekúnd.

**Chromium aj Firefox** prešli testom cez localhost aj otvorením priamo z disku. Scenáre zahŕňajú prehrávanie, prepnutie rúk a tempa, druhý výskyt taktov 19–22, plynulú slučku, automatický návrat po prestávke, prechod na krokovanie, oba zápisy oktáv, výber riadka nôt, import, export a odstránenie skladby po obnovení. Rozloženie sa kontrolovalo pri 1366 × 768, 1920 × 1080 a 2560 × 1440. [Takt 3](../screenshots/chromium-3.png) · [Takt 18](../screenshots/chromium-18.png) · [Takt 21](../screenshots/firefox-21.png)

Posledné samostatné meranie cez `make test-file` v režime bez okna pri 1920 × 1080 trvalo približne 12 sekúnd na prehliadač.

| Záznam | FPS | Intervaly nad 25 ms | Údery po viac než 16,7 ms | Vynechané údery |
|---|---:|---:|---:|---:|
| [Chromium](../screenshots/chromium-timing.json) | 60,00 | 0 / 724 | 0 / 37 | 0 |
| [Firefox](../screenshots/firefox-timing.json) | 58,02 | 22 / 702 | 7 / 37 | 0 |

Plánovač zvuku sa ani raz nemusel obnoviť. Výkon závisí od počítača a záťaže. Chromium v tomto meraní dosiahlo 60 FPS a vizuálny rozdiel do jednej snímky. Firefox tento cieľ nesplnil. Skript `make guide` overuje pripojenie, čakanie, odpojenie a nahrávanie cez virtuálny MIDI vstup v Chromiu. Fyzický klavír, posluch, latencia reproduktora a beh cez Podman zostávajú neoverené.

## Klavírne vzorky

Súbor `src/piano.ogg` obsahuje 30 osemdesekundových vzoriek v jednom kanáli pri 24 kHz. Pokrývajú MIDI tóny 21 až 108 v krokoch po troch poltónoch. Pri chybe dekódovania prehrávač použije lokálnu syntézu.

[Skript na prípravu vzoriek](../tools/samples.py) používa FluidR3 GM 3.1 (banka 0, program 0), FluidSynth a FFmpeg s libvorbis. Príkaz `make test-audio` skontroluje zvuk vložený do prenosného HTML. Pri výmene vzoriek zachovaj usporiadanie tónov a aktualizuj údaje o zdroji a licencii v [zostavovacom skripte](../tools/standalone.mjs) aj v distribučných súboroch.
