# Klavír na doma | Pôvodné zadanie projektu

Implementuj funkčnú webovú aplikáciu na učenie hry na klavíri podľa priloženého videa. Celé rozhranie je po slovensky. Používateľom je dieťa pri skutočnom klavíri a rodič, ktorý nahráva skladby. Dôležitý je okamih, keď spodná hrana farebného pruhu dosiahne klaviatúru. V tom okamihu zaznie tón, kláves sa opticky stlačí a zafarbí podľa ruky.

Najprv si prečítaj lokálne pokyny repozitára, tento súbor a FORMAT.md. Prezri snímky v reference/ a prehraj reference/ukazka.mp4, prípadne z nej extrahuj snímky pred úderom, počas neho a po uvoľnení. Zhodnoť existujúci projekt, zachovaj jeho nesúvisiace zmeny. Potom aplikáciu implementuj, spusti, skontroluj a oprav. Dokonči všetky povinné fázy v rámci jednej úlohy. Výstup má byť hrateľná aplikácia so zdrojovým kódom, testami a stručným návodom.

## 1. Analýza a hranice riešenia

Pracovný postup rodiča je **fotografia → ChatGPT → súbor .piano.json → lokálny prehrávač**. Rozpoznávanie fotografie prebieha mimo aplikácie. Dieťa má mať možnosť opakovať takt aj bez internetu. Pri zmene rýchlosti treba zachovať výšky tónov, trvanie stlačenia, oddelené ruky aj zmeny tempa v skladbe.

| Rozhodnutie | Dôvod |
|---|---|
| TypeScript v strict režime, Vite, HTML a CSS | Jeden statický build pre Firefox aj Chromium pod Linuxom. Jednoduché spustenie na Fedore. |
| Canvas 2D na klaviatúru, pruhy a efekty, bežné HTML na ovládanie | Priame súradnice klávesov, jednoduché kreslenie a prístupné ovládacie prvky. V novom projekte stačí vanilla TypeScript. |
| Web Audio API, lokálne vzorky klavíra, jeden čas prehrávania | Okamžité riadenie tempa, slučiek, hlasitosti a doznievania každej ruky. |
| JSON s dobami a deklaratívnymi udalosťami | Dá sa ručne opraviť vo vime, verzovať v Gite a generovať z fotografie bez špeciálneho editora. |
| Offline statická stránka na localhost | Bez účtu, API kľúča, telemetrie, cloudových požiadaviek a aplikačného servera. |

Žiadne OCR, volania AI, export MP4, nahrávanie mikrofónu ani povinné MIDI zariadenie v prvej verzii. Referenčné video a obrázky slúžia len na porovnanie. Nekopíruj ich do produkčného buildu. Žiadne prehrávanie videa pod falošnými ovládacími prvkami. Každý tón musí vychádzať z importovaných dát.

## 2. Čo má dieťa vedieť urobiť

Po otvorení je pripravený Valčík svetlušiek. Zobraz jeho prvé pruhy, ešte bez zvuku. Veľké tlačidlo **Hrať** spustí odpočítanie jedného taktu. Po ňom sa začína hra. Rodič vie namiesto ukážky otvoriť inú skladbu, pretiahnuť súbor do okna alebo vložiť JSON zo schránky. Žiadna úprava zdrojového kódu.

**Hlavný príbeh na prevzatie:** rodič načíta valčík, zvolí druhý výskyt taktov 19 až 22, nastaví 50 %, nechá znieť iba ľavú ruku a spustí slučku. Dieťa hrá pravú ruku podľa oranžových pruhov. Počas hry zvýši tempo na 60 %, zapne pravú ruku a zmení efekt na vlnu. Hudba pokračuje od rovnakej pozície, výšky sa nemenia a pri ďalšom návrate do taktu 19 sa neozve tón z predchádzajúceho kola.

### Viditeľné ovládanie

- Dominantnú časť výšky okna zaberá hracia plocha. Hore názov, označenie tempa, legenda rúk, pedál, zdrojový takt a počítanie dôb. Tenká linka ukazuje postup po celej rozbalenej skladbe. Výskyt repetície rozlišuj napr. „Takt 19 / 26 · 2. raz“.
- Dole v jednom kompaktnom pruhu umiestni Hrať/Pauza, Od začiatku, predchádzajúci a nasledujúci takt, priebeh, rýchlosť, výber rúk, slučku a nastavenia. Pri 1366 × 768 musia byť všetky klávesy viditeľné bez rolovania. Na menšej obrazovke schovaj menej používané prvky do rozbaľovacieho panela. Režim celej obrazovky má mať ľahko dostupnú pauzu.
- Rýchlosť 25–150 % po 5 percentuálnych bodoch, priame voľby 25, 50, 75 a 100 %. Zobraz aj aktuálne BPM po prepočte. Rýchlosť sa dá meniť aj za hry. Jedným klikom sa vráť na 100 %.
- Pre každú ruku samostatne zobraziť/skryť pruhy a klávesy, zapnúť/stlmiť zvuk a nastaviť hlasitosť. Predvoľby Obe, Len ľavá, Len pravá a Hráš pravú/Hráš ľavú. Pri posledných dvoch dieťa vidí obe ruky a počuje iba sprievod druhej. Zobrazenie rúk nesmie meniť rozsah klaviatúry za hry.
- Slučka A–B výberom výskytov taktov aj priamo z prehľadu skladby. B je posledný zahrnutý takt. Umožni jeden takt, zrušenie slučky, preskočenie na ďalší výskyt a opakovanie bez medzery. Voliteľne po každých N kolách pridaj 5 percentuálnych bodov po zvolený strop. Predvolene vypnuté. Počítaj prehratia, nehodnoť správnosť hry dieťaťa.
- Režim **Krok za krokom**. Pozastavené prehrávanie postupuje na nasledujúci odlišný začiatok tónov. Naraz zvýrazni celý akord oboch viditeľných rúk, zachovaj už držané tóny a krátko prehraj nové počuteľné tóny. Na ďalší krok čakaj. Pri spätnom kroku rekonštruuj stav. Návrat do prehrávania pokračuje z aktuálnej pozície.
- V nastaveniach odpočítanie 0, 1 alebo 2 takty, voliteľný metronóm s vlastnou hlasitosťou, názvy tónov, prstoklad len ak je dodaný, efekty, farby a posun synchronizácie. Žiadne povinné dialógy pri štarte.
- Medzerník prehrá/pauzuje, šípky doľava/doprava posúvajú po taktoch, v krokovaní po úderoch, +/− menia rýchlosť. Pri písaní v editore alebo ovládaní slidera neskracuj jeho natívne správanie. Prístupné popisy, fokus, pohodlné dotykové ciele, skratky aj myš.
- Po obnovení ponúkni poslednú skladbu a pozíciu bez automatického zvuku. Nastavenia ulož do localStorage, importované skladby do IndexedDB s možnosťou lokálneho odstránenia a exportu pôvodného JSON. Pri nedostupnom úložisku pokračuj v pamäti.

## 3. Vzhľad podľa referencie

Pri 1920 × 1080 má samotná scéna tieto súradnice. V aplikácii ich škáluj na dostupný priestor po odpočítaní ovládania. Udržuj spoločnú geometriu pre noty, čiary, efekty aj hit-test. Na porovnanie umožni počas testu vykresliť samotnú scénu v referenčnej veľkosti.

| Časť scény | Cieľ |
|---|---|
| Horná lišta | y 0–123, #101824. Názov tučným písmom Lora alebo podobným serifom, označenie tempa kurzívou. Ostatné Inter alebo podobné bezpätkové písmo. |
| Padajúce noty | y 124–749. Oktávy striedaj #152132 a #172435. Jemná mriežka po dobách a zreteľnejší začiatok taktu s číslom. |
| Klaviatúra | Hranica úderu y 750. Okraje 36 px. Pre valčík rozsah C2 až H5, spolu 28 bielych a 20 čiernych. Biele majú rozstup 66 px, plochu 64 × 308 px, čierne 41 × 192 px s tieňom. |
| Pruhy | Šírka 54 px nad bielym, 39 nad čiernym klávesom, zaoblenie 8 px, jemný svetlý okraj a zvislý prechod. Názov pri spodnej hrane. Pri krátkych tónoch zmenši alebo vynechaj text. |
| Ľavá ruka | Základ #52D6EF, svetlá #B1F7FF, tmavá #188CC9, text #063449. |
| Pravá ruka | Základ #FFB264, svetlá #FFE2AC, tmavá #E96B3D, text #56240E. |

Klávesy rozmiestni podľa poradia bielych tónov. Čierne daj medzi príslušné dvojice, nikdy medzi E/F alebo H/C. Pri inej skladbe vypočítaj rozsah raz na začiatku, zarovnaj na celé oktávy, orež na A0–C8 a ponúkni aj všetkých 88 klávesov. Stredné C4 označ bodkou, ostatné C aj číslom oktávy. Slovenské H a zobrazenie reálneho klávesu F pri E# sú predvolené. Voliteľne zobraz L/P na pruhoch, aby farba nebola jediným rozlíšením. Po zmene veľkosti okna a devicePixelRatio musí zostať os pruhu presne nad stredom klávesu.

### Efekty úderu

**Klasika** je predvolené správanie zo snímok. Pri údere sa spodná hrana klávesu zasunie o 5 referenčných pixelov, plocha sa zafarbí prechodom v odtieni ruky, na rozhraní sa objaví svetlá hrana. Na bielom klávese je tmavá bodka nad názvom, na čiernom názov tónu. Po pustení sa kláves vráti. Pedál predlžuje zvuk samostatne.

Pridaj nezávislé dekorácie, ktoré sa dajú kombinovať s klasikou.

| Efekt | Správanie | Nastavenie |
|---|---|---|
| Žiara | Mäkké svetlo okolo miesta dopadu | polomer, jas, dozvuk |
| Vlna | Rozširujúci sa miznúci polkruh nad klávesom | polomer, hrúbka, trvanie |
| Iskry | Krátke častice letiace nahor od konkrétneho klávesu | počet, rýchlosť, gravitácia, životnosť |
| Hviezdičky | Jemné rotujúce hviezdy vo farbe ruky | veľkosť, počet, trvanie |

Panel nech má náhľad úderu, vlastné farby rúk, intenzitu, trvanie v ms, vypínač každého efektu, režim Bez dekorácií a Obnoviť pôvodné. Vždy zostane čitateľné statické rozlíšenie stlačeného klávesu. Pri obmedzenom pohybe vypni dekorácie a mechanický pohyb. Zmena nastavenia nesmie zastaviť prehrávanie. Efekt spúšťaj iba raz na nový note-on podľa ID, aj pri opakovaní rovnakého tónu. Nepúšťaj ho na každej snímke ani spätne po seeku. Obmedz počet živých častíc, napr. na 300, a kresli ich za popismi. Pri výpadkoch zníž počet častíc ako prvý.

## 4. Dáta a architektúra

Použi FORMAT.md, schému a príklady v examples/. Zahrnutý starter/timeline.ts je spustiteľné jadro pre kompiláciu už overených dát. Prevezmi ho do projektu alebo zachovaj jeho správanie a testy. Súbory používajú triedenie podľa zdrojového taktu a čas v štvrťových jednotkách. Playlist, noty a efekty nezávisia od konkrétnej skladby. Identifikátory skladieb a texty zobrazuj ako text. Vstup nikdy nespúšťaj ako kód. Nepoužívaj eval, dynamické importy zo skladby ani HTML zo súboru.

Navrhované delenie podľa zodpovednosti

- **score** načíta najviac 2 MiB, overí JSON Schema 2020-12 napr. cez Ajv2020 a potom hudobné pravidlá. Chybové hlásenie v slovenčine uvádza cestu v JSON, takt a ruku, ak sú známe. Pri chybe ponechá predošlú skladbu. Review je upozornenie a zobrazí sa aj keď ide o odhad tempa.
- **timeline** rozbalí order, priradí výskytom číslo návštevy, prevedie akordy na samostatné hlasy a postaví časovú mapu. Identita noty, výška, ruka, začiatok, uvoľnenie prstom a koniec pedála sú rôzne údaje. Vstup ostáva nezmenený.
- **transport** vlastní prehrávanie, polohu, krokovanie, slučky a odpočet. Stavový model ready, counting, playing, paused, stepping, ended. Žiadne paralelné slučky pri opakovanom Hrať. Pri strate viditeľnosti alebo prerušení AudioContext bezpečne pozastav a umožni návrat.
- **audio** je sampler s časovým plánovaním a zrušením naplánovaných hlasov, samostatnými zbernicami rúk, metronómom a hlavným gainom. **renderer** berie pozíciu z transportu a kreslí scénu. **effects** má register typov s konfiguráciou, funkciami spawn, draw a reset. **ui/storage** spravuje ovládanie a perzistenciu. Zdrojové identifikátory a komentáre píš po anglicky v ASCII, texty rozhrania po slovensky s diakritikou.

### Zvuk

Dodaj počúvateľný akustický klavír použiteľný aj v offline builde. Preferuj lokálne klavírne vzorky s dovolenou redistribúciou a priloženou licenciou alebo lokálne vyrenderované jednotlivé tóny z oprávnene použiteľného soundfontu. Predloha vznikla s FluidSynth a TimGM6mb, preset 0, bank 0. Over podmienky balenia vzoriek, nič neťahaj pri prehrávaní zo siete. Ak dostupné zdroje neumožňujú zabaliť vzorky, implementuj plnohodnotnú lokálnu syntézu s viacerými harmonickými zložkami, úderom, útlmom a rezonanciou a zdokumentuj výmenu za vzorky. Nezostaň pri jednom oscilátore. Dodaj aj náhradný zvuk pri chybe dekódovania.

Vzorky priprav vopred pre potrebné výšky. Rešpektuj velocity, vyhni sa clippingu pri akordoch, ukončuj tón krátkou obálkou bez prasknutia. Umožni viac hlasov s rovnakou výškou pod pedálom. Ak transponuješ susednú vzorku, pomer je 2^((cieľový MIDI tón − základ vzorky)/12). Rýchlosť učenia do tohto pomeru nikdy nevstupuje.

### Jedna časová os

Čas skladby pri 100 % označ S. V čase t podľa hodín AudioContext platí `S = S0 + (t - t0) * rate`, kde rate je napr. 0.75. Pri zmene rýchlosti najprv dopočítaj aktuálne S starou rýchlosťou, ulož novú kotvu (S, t) a až potom novú rýchlosť. BPM úseku sa tým nemení v zdrojových dátach. Udalosti používajú absolútne pozície v rozbalenej časovej mape. Plánuj dopredu približne 100 ms každých 20 až 25 ms. Časovač len dopĺňa front. Tóny spúšťaj presným časom Web Audio. requestAnimationFrame iba kreslí.

Pri zmene tempa zruš budúce štarty starej generácie, preplánuj konce aktuálnych hlasov bez nového úderu a pokračuj od novej kotvy. Neplánuj neodvolateľný stop vzdialený niekoľko sekúnd, ak by bránil spomaleniu držaného tónu. Pri pauze, výmene skladby, presune či hranici slučky odstráň neplatné štarty aj dozvuky. Pri obnovení uprostred noty zobraz správnu polohu a obnov zvuk s príslušným offsetom a krátkym nábehom. Na začiatku slučky rekonštruuj aj viazané tóny zo skoršieho taktu. Zvuky za hranicou B nevstupujú do nového kola. Interval slučky je polootvorený. Za posledným taktom v náhľade plynulo zobraz začiatok ďalšieho kola. Pri preskoku cez viac snímok použi aktuálny čas a vynechaj staré efekty.

Pre kreslenie použi odhad počuteľného času cez getOutputTimestamp, ak je použiteľný. Inak použi currentTime a jednorazovú korekciu výstupnej latencie. Nekombinuj dve kompenzácie tej istej latencie. Pridaj manuálnu korekciu obrazu ±250 ms pre Bluetooth, kladná hodnota obraz oneskorí. Interval držania je [start, keyUp). Predvolený predstih je 626/240 ≈ 2.61 sekundy v skutočnom čase, voliteľný 1 až 6 sekúnd. V ustálenom tempe platí

```text
pxPerSec = rollHeight / previewSeconds
bottom = strikeY - (timeAt(start) - S) / rate * pxPerSec
top    = strikeY - (timeAt(keyUp) - S) / rate * pxPerSec
```

Orezávaj pruhy na hraciu plochu. Rovnako počítaj taktové čiary. Pri zmene rýchlosti prepočítaj budúce vzdialenosti, bez skoku aktuálnej hudobnej pozície. Vizuálny predstih ovplyvňuje len obraz. Na každej snímke vyber iba viditeľné a ešte držané tóny, použi index zoradených udalostí. Nevytváraj bitmapu na celú skladbu.

## 5. Realizácia a prevzatie

1. **Dáta.** Najprv spusti priložené testy. Pridaj validáciu, negatívne vstupy, import a prevod údajov. Over príklady v examples/ a samostatný cudzí súbor bez názvu valčíka.
2. **Hrateľný základ.** Prepoj klavír, časovú os a Canvas. Už v tejto fáze musia fungovať obe ruky, zmeny tempa, pauza, presun a efekt Klasika. Porovnaj snímky so vzorom.
3. **Nácvik.** Doplň rýchlosť za hry, slučky, krokovanie, nastavenia rúk, odpočítanie, metronóm, efekty a lokálne uloženie.
4. **Overenie.** Spusti typovú kontrolu, testy, produkčný build a E2E scenáre v prehliadačoch Firefox a Chromium. Vyrieš vzniknuté chyby. Zaznamenaj konkrétne výsledky a limity merania v README.

| Akceptačný test | Očakávanie |
|---|---|
| Valčík | 26 zdrojových taktov, 50 výskytov, 390 jednotlivých úderov, 238 ľavých a 152 pravých. Začiatok 19. taktu na 35. a 43. výskyte v poradí od 1. |
| Dĺžka | Pri pravidelnom tempe bez odpočtu a dozvuku 98.571 s pri 100 %, 131.429 s pri 75 %, 197.143 s pri 50 %. Referenčné video má odpočet, drobné tempové odchýlky a fermátu. Zhodu posudzuj podľa rovnakej noty a doby. |
| Viazanie | V 17. takte sa postupne pridajú A4, C5, F5 pravej ruky a všetky držia cez 18. takt bez nového úderu. C3 v prvom takte prestane svietiť pri 0.76, pedál ho drží po 2.95 štvrťovej jednotky. |
| Technický príklad | test.piano.json má dva takty dvakrát, 12 s pri 100 %. Over Db3, Bb4, E#5, prstoklad, zmenu tempa počas viazania a opakovaný rovnaký tón. |
| Zmena rýchlosti | Pri 100 → 50 → 125 % počas akordu nevznikne duplicitný útok, trvalé svietenie ani zmena frekvencie A4. Pri opakovanom rýchlom posúvaní nesmie zaznieť starý plán. |
| Slučka | 20 kôl jedného taktu aj viac taktov, správny počet úderov, bez ďalšieho úderu na hranici, bez hromadenia hlasov alebo časového posunu. Over slučku od 18. taktu. |
| Čas a výkon | Automatizovane porovnaj pozície pruhov a stav klávesu v čase útoku a uvoľnenia. Cieľ je 60 fps pri 1080p a vizuálny rozdiel voči plánovanému zvuku do jednej snímky pri stabilnom 60 Hz. Odmeraj počet oneskorených snímok. Fyzickú latenciu reproduktora reportuj oddelene, iba ak ju skutočne zmeriaš. |
| Vzhľad | Ulož porovnateľné screenshoty pre takt 3, 18 a 21. Over 1366 × 768, 1920 × 1080 aj 2560 × 1440, čierne klávesy, žiadny prekrytý ovládací prvok. Pri vypnutí dekorácií ostane vidno stlačenie. |
| Offline a chyby | Načítaj build z localhost bez prístupu na internet, prehraj obidva príklady. Zlý názov tónu, rozsah mimo klavíra, obrátený interval pedála, neplatná verzia, príliš veľký JSON ani text s HTML nesmú zhodiť aplikáciu. |

Dodaj zdrojové súbory, lockfile, README po slovensky, licencie zdrojov zvuku a fontov, testy a screenshoty. V repozitári majú fungovať `npm ci`, `npm run dev`, `npm run typecheck`, `npm test`, `npm run test:e2e` a `npm run build`. V README uveď požadovanú verziu Node, inštaláciu prehliadačov na testy a jednoduché spustenie buildu napr. `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist`. Pripoj PREPIS.md k návodu na pridanie skladby. Do reportu jasne oddeľ vykonané testy od neoverených cieľov.

## Neskoršie rozšírenia mimo prvej verzie

Po dokončení základu je prirodzeným ďalším krokom MIDI vstup z digitálneho piana. Režim čakania postúpi až po zahratí očakávaného akordu vybranej ruky. Navrhni transport tak, aby vedel prijať externé potvrdenie kroku. Ďalšie možnosti sú import MusicXML, prehrávanie vybraných hlasov z MIDI a export cvičného videa. Nevyžaduj ich na používanie prvej verzie.
