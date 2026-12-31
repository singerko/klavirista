# Ako cvičiť s Klavírom na doma

**[Spustiť aplikáciu na klavirista.premna.sk](https://klavirista.premna.sk/)**

[Rýchle spustenie](../README.md#rýchle-spustenie) · [Skladby](#skladby) · [Nácvik ľavej a pravej ruky](#nácvik-jednej-ruky-so-sprievodom) · [Zdieľanie so žiakmi](#zdieľanie-so-žiakmi) · [Tempo](#tempo-a-ruky) · [Slučka](#slučka) · [Krokovanie](#krokovanie) · [Noty](#noty) · [Nastavenia](#nastavenia) · [Efekty](#efekty) · [MIDI](#midi) · [Nahrávky](#nahrávky) · [Plynulosť a zvuk](#plynulosť-a-zvuk)

## Prvá minúta pri klavíri

1. Otvor aplikáciu. Pri prvom otvorení čaká **Valčík svetlušiek** na stlačenie **Hrať**.
2. Dole klikni na **100 % · 84 BPM** a vyber **50 %**. V **Ruky** zvoľ **Hráš pravú** a zavri panel krížikom.
3. Stlač **Hrať**. Po odpočte počuješ ľavú ruku. Zahraj pravou, keď sa spodný okraj oranžového pruhu dotkne klávesu. Drž ho, kým pruh nezmizne.
4. Ak nestíhaš, stlač **Krok**. Každý ďalší úder si môžeš prezrieť vlastným tempom.

![Valčík svetlušiek počas hry s rozsvietenými klávesmi a ovládaním](obrazovky/hra.png)

**Hore** otvoríš skladby kliknutím na názov. Vedľa neho vidíš tempo, farby rúk a prstov, stav pedála, takt a aktuálnu dobu. Kliknutím na takt otvoríš výber slučky. Tenká čiara pod lištou ukazuje postup skladbou.

**Dole** nájdeš prehrávanie, návrat na začiatok, pohyb medzi taktmi, krokovanie, časový posuvník, rýchlosť, ruky, slučku, nastavenia ⚙ a celú obrazovku ⛶. Na menšom displeji otvor ⚙, kde sú dostupné aj ovládače skryté z lišty.

| Kláves | Počas hry | Pri krokovaní |
|---|---|---|
| Medzerník | Pauza alebo pokračovanie | Spustí plynulé prehrávanie |
| ← a → | Predchádzajúci alebo ďalší takt | Predchádzajúci alebo ďalší úder |
| + a − | Zmena o 5 percentuálnych bodov | Upraví tempo ďalšieho prehrávania |
| Esc | Zavrie panel | Zavrie panel |

Pri písaní do poľa alebo práci s posuvníkom majú prednosť jeho vlastné klávesy.

## Skladby

**Názov skladby → Skladby**

| Otvorenie a prepis | Poznámky k skladbe |
|---|---|
| ![Panel Skladby](obrazovky/skladby.png) | ![Pokyn na držanie tónov od taktu 17](obrazovky/upozornenia.png) |

- **Otvoriť súbor .piano.json** načíta skladbu do 2 MiB. Môžeš ju aj pretiahnuť do okna alebo vložiť text a vybrať **Načítať vložený JSON**.
- **Nová skladba z nôt** ponúka [zadanie na prepis](../src/prepis.md). Skopíruj ho alebo stiahni, v externom chate prilož vlastné noty a výsledný JSON otvor v aplikácii. Tlačidlá na otvorenie chatu vyžadujú internet. Súbory prikladáš sám.
- **⚠ → Na kontrolu** zobrazí poznámky autora prepisu. Kliknutím na poznámku skočíš na dané miesto. Pri neplatnom vstupe ostáva pôvodná skladba otvorená. Voľba **Kopírovať opravu pre model** pripraví hlásenie pre ten istý chat.
- **Moje skladby** obsahujú importy aj skladby vytvorené cez MIDI. **Exportovať** uloží skladbu vo formáte Piano v1. Po voľbe prsta sa tlačidlo zmení na **Exportovať s prstokladom**. **Odstrániť** vyžaduje potvrdenie. Totožný súbor obnoví uloženú pozíciu. Zmenený obsah sa uloží zvlášť.

Knižnica je viazaná na konkrétny prehliadač, profil, adresu a port. Pri nedostupnom úložisku sa zmeny stratia po zatvorení stránky. Pred vymazaním údajov prehliadača si skladby exportuj.

### Nová skladba z MIDI

![Nahrávanie vlastnej skladby v trojštvrťovom takte](obrazovky/nova-midi.png)

Ak prehliadač nepodporuje Web MIDI, pod nadpisom sa zobrazí upozornenie a tlačidlo **Nahrať z klavíra** bude neaktívne. Na počítači skús Google Chrome, Mozilla Firefox alebo Microsoft Edge. Na Androide skús Chrome. Súbory `.piano.json` môžeš naďalej otvárať a prehrávať.

1. Klikni na názov skladby a v časti **Nová skladba z MIDI** vyber **Nahrať z klavíra**. Pripoj digitálny klavír cez USB a podľa potreby stlač **Pripojiť klavír**. Povoľ prehliadaču prístup k MIDI.
2. Zadaj názov, tempo a takt. Pri hre oboma rukami aplikácia priradí tóny pod stredným C ľavej ruke a od stredného C pravej. Ak nahrávaš jednu ruku, vyber **Iba ľavá** alebo **Iba pravá** bez ohľadu na výšku tónov.
3. Stlač **Spustiť nahrávanie**. Čas začne plynúť pri prvom tóne. Hraj bez predlohy, aplikácia zaznamená aj silu úderov a pedál. Potom stlač **Zastaviť nahrávanie**. Pri odpojení klavíra alebo skrytí stránky sa nahrávanie zastaví automaticky.
4. Skontroluj názov, tempo, takt a ruky. Tempo a takt určujú hranice taktov, rytmus hry sa zachová. Vyber **Uložiť do knižnice**. Skladba sa otvorí na prehratie a úpravu prstokladu. Cez názov skladby sa dostaneš k [exportu pre žiakov](#zdieľanie-so-žiakmi).

Ak chceš hrať podľa už otvorenej skladby a porovnať svoj výkon s predlohou, použi [Nahrať moju hru](#nahrávky).

### Zdieľanie so žiakmi

1. Otvor vlastnú skladbu alebo ukážkový valčík. Zapni **⚙ → Prstoklad**, klikni na padajúci tón a vyber prst. Voľba platí pri každom opakovaní taktu.
2. Klikni na názov skladby. V časti **Moje skladby** pod príslušným názvom vyber **Exportovať s prstokladom**. Súbor obsahuje pôvodné noty a tvoje voľby. Automatické odhady sa zapíšu iba vtedy, keď ich potvrdíš kliknutím. Cez **Stiahnuť originál** získaš aj nezmenený súbor.
3. Pošli žiakovi stiahnutý súbor `.piano.json`. Žiak otvorí [aplikáciu](https://klavirista.premna.sk/), klikne na názov skladby a vyberie **Otvoriť súbor .piano.json**. Po zapnutí prstokladu uvidí tvoje čísla prstov. Môže si ich upraviť a poslať ti svoju verziu.

Pozícia, rýchlosť nácviku, slučka, nastavenia a pokusy zostanú v tvojom prehliadači. Ak chceš poslať aj ukážku svojej hry, exportuj konkrétnu [nahrávku](#nahrávky) zvlášť.

## Tempo a ruky

| Dole → percentá a BPM | Dole → Ruky |
|---|---|
| ![Panel rýchlosti](obrazovky/tempo.png) | ![Výber rúk a hlasitosti](obrazovky/ruky.png) |

Posuvník mení tempo od **25 do 150 %** po 5 bodoch. Rýchle voľby sú 25, 50, 75 a 100 %. BPM ukazuje tempo aktuálneho úseku po prepočte. Rýchlosť môžeš meniť aj počas hry. Výška tónov sa zachová.

## Nácvik jednej ruky so sprievodom

1. Na spodnej lište medzi rýchlosťou a slučkou klikni na **Ruky**. Panel otvoríš aj cez **⚙ Nastavenia → Ruky**.
2. Vyber ruku, ktorú budeš hrať ty. Aplikácia stlmí jej zvuk a prehrá iba druhú ruku. Pruhy oboch rúk zostanú viditeľné.
3. Zavri panel krížikom a stlač **Hrať**. Cvičiť môžeš aj na akustickom klavíri bez MIDI.

| Cvičíš ľavú ruku | Cvičíš pravú ruku |
|---|---|
| Vyber **Hráš ľavú**. Ty hráš podľa modrých pruhov, aplikácia hrá pravú ruku. | Vyber **Hráš pravú**. Ty hráš podľa oranžových pruhov, aplikácia hrá ľavú ruku. |
| ![Hráš ľavú. Zvuk je zapnutý iba pri pravej ruke.](obrazovky/hras-lavu.png) | ![Hráš pravú. Zvuk je zapnutý iba pri ľavej ruke.](obrazovky/hras-pravu.png) |

### Ako upraviť sprievod

- **Chcem tichší sprievod.** Ak cvičíš ľavú ruku, zníž **Pravá ruka → Hlasitosť**. Ak cvičíš pravú, zníž **Ľavá ruka → Hlasitosť**.
- **Chcem vidieť iba svoje tóny a počuť sprievod.** Pri sprievodnej ruke vypni **Zobraziť** a nechaj zapnutý **Zvuk**.
- **Chcem cvičiť úplne potichu.** Vypni **Zvuk** pri oboch rukách. Ak je zapnutý metronóm, vypni ho v nastaveniach a nastav odpočet na 0.

### Kedy použiť Len ľavá alebo Len pravá

Ak si chceš najprv vypočuť part, ktorý sa učíš, zvoľ **Len ľavá** alebo **Len pravá**. Aplikácia zobrazí a prehrá iba vybranú ruku. Keď chceš túto ruku zahrať sám so sprievodom druhej, prepni na **Hráš ľavú** alebo **Hráš pravú**. Voľbou **Obe** opäť uvidíš aj počuješ oba party.

## Slučka

**Slučka** dole alebo **Takt** hore otvorí panel **Takty a slučka**.

![Druhý výskyt taktov 19 až 22 pri polovičnej rýchlosti](obrazovky/slucka.png)

1. Vyber **A · prvý takt** a **B · posledný takt**. Pre druhé opakovanie valčíka vyber **19 · 2. raz** až **22 · 2. raz**. Prehrá sa aj celý takt 22. V mriežke prvé kliknutie vyberie jeden takt a druhé rozšíri rozsah.
2. **Prejsť na A** presunie prehrávač bez opakovania. **Ďalší výskyt** nájde ďalší výskyt rovnakého úvodného taktu.
3. **Prestávka po kole** je predvolene 5 sekúnd. Pri 0 sa kolá spoja plynulo. Pri prestávke sa pred ďalším kolom zopakuje nastavený odpočet. **Hrať** čakanie skráti, **Krok** automatický návrat zruší.
4. Pre postupné zrýchľovanie nastav napríklad **+5 % po N kolách** na 2 a **Strop** na 80. Pri štarte na 50 % sa každé dve kolá tempo zvýši o päť bodov až po 80 %. Hodnota N = 0 zrýchľovanie vypne.
5. Stlač **Spustiť slučku**. Číslo pri tlačidle počíta dokončené kolá. **Zrušiť slučku** umožní pokračovať ďalej. **↺ Od začiatku** vypne slučku a vráti sa na začiatok skladby.

## Krokovanie

![Krok s oddelenými pokynmi pre ľavú a pravú ruku](obrazovky/krok.png)

**Krok** zastaví plynulú hru pri ďalšom nástupe. **Stlač** označuje nové tóny, **Drž** už stlačené. Znamienko + spája tóny hrané naraz. Číslo v zátvorke označuje prst. Podržaním kurzora nad pokynom zobrazíš pôvodný zápis. Ak riadok chýba, zapni **⚙ → Názvy tónov**. Vráť sa šípkou alebo pokračuj cez **Hrať**.

## Noty

![Notová osnova nad padajúcimi tónmi s aktuálnym a ďalším riadkom](obrazovky/noty.png)

Zapni **⚙ → Noty nad padajúcimi tónmi**. Zvislá čiara sleduje polohu v aktuálnom riadku. Pod ním vidíš nasledujúci riadok. Osnova vzniká z časov a tónov skladby, takže rozdelenie riadkov sa môže od tlačenej predlohy líšiť.

Kliknutím na riadok nastavíš jeho opakovanie. Pri prehrávaní jedného riadka sa druhý skryje. Pozastav hru, ak chceš pridať susedný riadok. Kliknutím na vybraný riadok ho odoberieš. Pri poslednom vybranom riadku sa slučka zruší.

### Posuvný riadok nôt

![Posuvná osnova s vybranými taktmi 4 a 5](obrazovky/posuvne-noty.png)

Zapni **⚙ → Posuvný riadok nôt**. Osnova sa zobrazí automaticky. Pri hraní sa noty plynulo posúvajú doľava a zvislá čiara zostáva pri strede obrazovky. Vypnutím tejto voľby sa vrátiš k dvom riadkom.

1. Klikni na prvý takt pasáže. Hra sa pozastaví a vybraný takt sa zvýrazní. Ak chceš cvičiť iba tento takt, stlač **Hrať**.
2. Ťahaním osnovy doľava alebo doprava či kolieskom myši nájdi druhý koniec pasáže. Posun nemení výber ani miesto, odkiaľ začneš hrať.
3. Klikni na posledný takt. Vyberú sa aj všetky takty medzi nimi. Môžeš postupovať aj odzadu. Pri opakovaniach sleduj údaj **2. raz** pri čísle taktu.
4. Stlač **Hrať**. Osnova sa vráti na začiatok výberu a pasáž sa bude opakovať podľa nastavení [slučky](#slučka).

Kliknutím na susedný takt výber rozšíriš. Kliknutím dovnútra označenej pasáže slučku zrušíš.

## Nastavenia

**⚙** je vpravo dole. Na nízkej obrazovke posuň obsah panela nadol. Krížik ho zavrie, zmeny platia hneď.

![Celý panel nastavení vrátane prstokladu a korekcie obrazu](obrazovky/nastavenia.png)

| Voľba | Ako ju použiť |
|---|---|
| Odpočet (takty) | 0 spustí hru hneď, 1 alebo 2 dajú čas pripraviť ruky. |
| Metronóm a Hlasitosť kliku | Zapni pravidelné kliknutia a nastav ich silu nezávisle od klavíra. |
| [Ruky](#nácvik-jednej-ruky-so-sprievodom) | Vyber ruku na nácvik a nastav zvuk, hlasitosť a zobrazenie sprievodu. |
| Názvy tónov | Zobrazí označenia a slovné pokyny pri krokovaní. |
| Slovenské oktávy | Stredné C sa označí **c1**. Po vypnutí sa zobrazí **C4**. |
| Prstoklad | Farba pásika a číslo pri spodnom okraji tónu označujú prst. 1 je palec, 2 ukazovák, 3 prostredník, 4 prstenník a 5 malíček na oboch rukách. Aplikácia rešpektuje zadané čísla a chýbajúce odhaduje. Náročné miesta si over s učiteľom. Prst zmeníš kliknutím na padajúci tón. Voľba platí vo všetkých opakovaniach taktu a pamätá si ju tento prehliadač. Ak majú dva naraz držané tóny jednej ruky rovnaký prst, oba sú červené a hore je varovanie s tlačidlom **Ukázať**, kým jeden z nich nezmeníš. Úpravy zrušíš tlačidlom **Zrušiť moje úpravy prstov**. |
| Označenie Ľ / P | Doplní písmená rúk k tónom, aby sa dali rozlíšiť aj bez farieb. |
| Všetkých 88 klávesov | Zobrazí celý nástroj. Pri vypnutí sa rozsah prispôsobí skladbe. |
| Noty nad padajúcimi tónmi | Pridá [notovú osnovu](#noty) s výberom riadkov. |
| Posuvný riadok nôt | Zapne [plynulý posun a výber taktov](#posuvný-riadok-nôt) priamo v osnove. |
| Prestávka po kole slučky | Rovnaká hodnota ako v paneli Slučka, od 0 do 30 sekúnd. |
| Predstih | Nastaví, koľko sekúnd dopredu vidíš pruhy. Skús 4 s pre viac času na čítanie. Rozsah je 1 až 6 s. |
| Oneskorenie obrazu | Ak pri Bluetooth vidíš úder skôr, než ho počuješ, pridaj napríklad 30 ms. Ak ho počuješ skôr, hodnotu zníž. Rozsah je −250 až +250 ms. |

## Efekty

**⚙ → Efekty**

![Panel Efekty úderu so zapnutou vlnou](obrazovky/efekty.png)

Klikni na vzorku farby pri každej ruke. Zapni jednu alebo viac dekorácií a cez **Náhľad** si ich vyskúšaj. **Intenzita** mení jas a **Trvanie** určuje, ako dlho efekt zostáva na obrazovke.

- **Žiara** zvýrazní miesto úderu. Nastav jej polomer.
- **Vlna** sa rozšíri nad klávesom. Uprav polomer a hrúbku čiary.
- **Iskry** reagujú na počet, rýchlosť a gravitáciu.
- **Hviezdičky** využívajú aj veľkosť častíc.

**Bez dekorácií** ponechá farebné zvýraznenie klávesov. **Obnoviť pôvodné** vráti pôvodné farby a efekty. Ak má systém zapnuté obmedzenie pohybu, dekorácie zostávajú vypnuté.

## MIDI

**⚙ → Nácvik s klavírom**

![Pripojený testovací MIDI klavír v režime čakania na tóny](obrazovky/midi.png)

1. Pripoj digitálny klavír dátovým USB káblom a zapni ho. Použi lokálny server cez `make run` alebo HTTPS a prehliadač s podporou Web MIDI.
2. Vyber **Pripojiť klavír** a povoľ prístup v prehliadači. Skontroluj názov vstupu pri **Pripojené**. **Ukázať moje klávesy** zvýrazní tvoje stlačenia na klaviatúre.
3. V paneli **Ruky** vyber napríklad **Hráš pravú**. Aplikácia čaká na zobrazenú stlmenú ruku. Ak žiadna zobrazená ruka nie je stlmená, sleduje všetky zobrazené ruky.
4. Vyber režim a spusti hru.

| Režim | Čo sa stane |
|---|---|
| Nečakať | Predloha pokračuje v zvolenom tempe. Vhodné na skúšku rytmu. |
| Čakať na tóny | Pri nástupe sa prehrávanie zastaví, kým nezahráš všetky očakávané tóny. |
| Držať správne | Pri predčasnom pustení klávesu sa predloha zastaví. Pokračuje po jeho opätovnom stlačení. |

Ak sa klavír odpojí počas čakania, skontroluj kábel, obnov spojenie a pokračuj cez **Hrať**. Bez klavíra môžeš cvičiť ručne cez **Krok**.

## Nahrávky

**⚙ → Nácvik s klavírom → Nahrať moju hru** alebo **Nahrať** na spodnej lište po pripojení MIDI.

![Výsledok krátkej skúšobnej nahrávky s vynechanými tónmi](obrazovky/porovnanie.png)

Aplikácia zaznamenáva MIDI udalosti klávesov a pedála. Mikrofón nepoužíva. Nahrávku ukonči cez **Stop** alebo dohratím vybraného úseku. Pri slučke sa zaznamená jedno kolo.

- **Moja hra** porovná nástupy tónov s predlohou. Žltá označuje spárovaný tón s odchýlkou nad 120 ms, červená tón navyše a prerušovaný obrys vynechaný tón. Percentá vyjadrujú podiel správnych nástupov z očakávaných tónov.
- Kliknutím na takt v časti **Kde boli chyby** prejdeš na problémové miesto. Zvoľ **Prehrať moju hru**, **Nahrať znova** alebo **Späť na predlohu**.
- V **Nácvik s klavírom → Moje nahrávky** nájdeš najviac päť posledných pokusov pre skladbu. Jednotlivé pokusy môžeš odstrániť. Zostávajú v danom prehliadači.

V paneli **Moja hra** vyber **Exportovať nahrávku ako skladbu**. Vznikne samostatný súbor `.piano.json` so zahranými tónmi, ich časovaním, silou úderov a pedálom. Pri nácviku jednej ruky sa automatický sprievod do súboru nepridáva. Pri prehratí na 100 % zaznie nahrávka v tempe, v ktorom si hral.

Pri tónoch spárovaných s predlohou sa prenesie ruka a zapísaný alebo upravený prstoklad. MIDI neoznamuje, ktorý prst si použil. Pri nespárovaných tónoch aplikácia použije zvolenú ruku, pri hre oboma rukami rozdelí tóny podľa stredného C. Po otvorení súboru môžeš prsty doplniť a skladbu znovu exportovať.

Obrázky MIDI a porovnania vznikli s virtuálnym vstupom. Na ukážke je zámerne krátky pokus s jedným zahraným tónom.

## Plynulosť a zvuk

**⚙ → Plynulosť a zvuk**

![Diagnostický panel s meraním a exportom](obrazovky/meranie.png)

Stlač **Vynulovať**, zavri panel a hraj aspoň 20 sekúnd. Potom pozastav hru a vráť sa do panela. **Uložiť výsledky** stiahne súbor `klavir-meranie.json`. Čísla na obrázku ilustrujú krátku skúšku.

| Problém | Čo skontrolovať |
|---|---|
| Nepočujem predlohu | Stlač Hrať, v Ruky skontroluj Zvuk a Hlasitosť. Pri MIDI over, či predloha nečaká na tvoju hru. |
| Klavír znie inak | V položke Zdroj zvuku skontroluj, či sa načítali klavírne vzorky. Pri chybe dekódovania sa použije náhradná syntéza. |
| Obraz trhá | Pozri intervaly nad 25 ms. Skús vypnúť dekorácie a zopakuj meranie na rovnakom úseku. |
| Úder vidím inokedy, než ho počujem | Vyskúšaj káblové slúchadlá a dolaď Oneskorenie obrazu. Panel meria časovanie aplikácie. Fyzickú latenciu reproduktora z neho nezistíš. |

[Späť na začiatok](#ako-cvičiť-s-klavírom-na-doma) · [Technická dokumentácia a testy](VYVOJ.md)
