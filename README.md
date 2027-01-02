# Klavír na doma

**[Spustiť aplikáciu na klavirista.premna.sk](https://klavirista.premna.sk/)**

Klavír na doma je webová aplikácia na cvičenie pri akustickom aj digitálnom klavíri. Sleduj padajúce tóny alebo notovú osnovu, spomaľ si náročnú pasáž a opakuj ju po taktoch. Cvičiť môžeš aj bez internetu.

**[Obrázkový návod](docs/README.md)** · [Nácvik jednej ruky](docs/README.md#nácvik-jednej-ruky-so-sprievodom) · [Spustenie](#rýchle-spustenie) · [Nastavenia](docs/README.md#nastavenia) · [MIDI](docs/README.md#midi)

**[Videonávod na YouTube – Ako používať Klavír na doma](https://youtu.be/-fkTQj9YFjk)**

[![Prehrať videonávod na YouTube – Ako používať Klavír na doma](docs/videonavod.png)](https://youtu.be/-fkTQj9YFjk)

## Ako cvičiť každú ruku zvlášť

**Ty hráš jednou rukou, aplikácia prehráva druhú ako sprievod.** Na spodnej lište otvor **Ruky** alebo vyber **⚙ Nastavenia → Ruky**. Funguje to aj bez MIDI.

| Chcem cvičiť | Vyberiem | Z aplikácie počujem |
|---|---|---|
| Ľavú ruku | **Hráš ľavú** | iba pravú ruku |
| Pravú ruku | **Hráš pravú** | iba ľavú ruku |

Obe ruky zostanú na obrazovke. Hlasitosť nastavíš pri ruke, ktorá hrá sprievod. [Pozri nastavenie oboch režimov na obrázkoch](docs/README.md#nácvik-jednej-ruky-so-sprievodom).

## Ako si precvičiť náročnú pasáž

Na ukážke **Valčík svetlušiek** si skús zahrať takty 17 a 18. Pravou rukou postupne pridávaj tóny a drž ich cez taktovú čiaru.

1. **Spomaľ na 50 %.** Klikni na údaj s percentami a BPM na spodnej lište. Výška tónov sa pri spomalení zachová.
2. **Vyber takty.** V paneli [Slučka](docs/README.md#slučka) nastav prvý a posledný takt alebo na ne klikni priamo v [posuvnom riadku nôt](docs/README.md#posuvný-riadok-nôt). Prestávku medzi kolami nastav na 0 sekúnd, ak chceš hrať bez prerušenia.
3. **Rozober akordy.** Stlač **Krok**. Pri každej ruke uvidíš, ktoré tóny máš stlačiť a ktoré ešte držať. Šípkami sa môžeš vrátiť aj o jediný úder.
4. **Pridaj tempo.** Keď úsek zvládneš, stlač **+** alebo v slučke nastav automatické zrýchľovanie po niekoľkých kolách.

| [Krokovanie](docs/README.md#krokovanie) | [Čítanie nôt](docs/README.md#noty) |
|---|---|
| [![Pokyny pre obe ruky](docs/obrazovky/krok.png)](docs/README.md#krokovanie) | [![Osnova s dvoma riadkami](docs/obrazovky/noty.png)](docs/README.md#noty) |

S [digitálnym klavírom cez MIDI](docs/README.md#midi) môže predloha počkať, kým zahráš celý akord. Svoju hru si môžeš aj [nahrať a porovnať s predlohou](docs/README.md#nahrávky). Aplikácia zaznamenáva MIDI udalosti bez použitia mikrofónu.

## Rýchle spustenie

Ak už máš súbor **`Klavir.html`**, otvor ho vo Firefoxe alebo Chromiu a stlač **Hrať**. Súbor obsahuje klavírne zvuky a pôvodnú cvičnú skladbu [Valčík svetlušiek](klavir/README.md).

### Spustenie zo zdrojového kódu

Potrebuješ Git, Node.js 22.23.4 alebo 24, npm, GNU Make a Python 3.

```sh
git clone https://github.com/singerko/klavirista.git
cd klavirista
make run
```

Otvor [Klavír na doma v prehliadači](http://127.0.0.1:8080/Klavir.html). Pri prvom spustení sa nainštalujú závislosti a vytvorí sa aj prenosný súbor `dist/Klavir.html`. Na používanie MIDI a ukladanie skladieb odporúčame spúšťať aplikáciu cez lokálny server.

## Vlastné skladby

Klikni na názov skladby a vyber **Otvoriť súbor .piano.json** alebo súbor pretiahni do okna. Ak máš noty na fotografii či v PDF, v paneli **Skladby → Nová skladba z nôt** nájdeš zadanie na prepis v externom chate.

**[Nová skladba z MIDI](docs/README.md#nová-skladba-z-midi)** · Klikni na názov skladby a v časti **Nová skladba z MIDI** vyber **Nahrať z klavíra**. Nahraj vlastnú hru bez predlohy, pomenuj ju a ulož do knižnice. Potom môžeš upraviť prstoklad a poslať skladbu žiakom.

**[Zdieľanie so žiakmi](docs/README.md#zdieľanie-so-žiakmi)** · Po úprave prstov klikni na názov skladby a v časti **Moje skladby** vyber **Exportovať s prstokladom**. Vlastnú hru z MIDI klavíra uložíš cez **Moja hra → Exportovať nahrávku ako skladbu**. Žiak otvorí ktorýkoľvek z týchto súborov priamo v aplikácii.

Knižnica, nastavenia a MIDI nahrávky sa ukladajú v prehliadači. Pred vymazaním údajov si skladby aj vybrané nahrávky exportuj.

[Pridanie skladby krok za krokom](docs/README.md#skladby) · [Pokyny na prepis](klavir/PREPIS.md) · [Formát Piano v1](klavir/FORMAT.md) · [Vzorový súbor](klavir/examples/test.piano.json)

## Vývoj a testovanie

[Technická príručka](docs/VYVOJ.md) obsahuje príkazy na zostavenie aplikácie, kontrolu skladieb, spustenie testov v Chromiu a Firefoxe aj [výsledky meraní](docs/VYVOJ.md#výsledky-overenia).

## Zvuk a licencie

Zdrojový kód aplikácie a skladba Valčík svetlušiek sú pod [licenciou MIT](LICENSE).

Klavírne vzorky pochádzajú zo zvukovej banky **FluidR3 GM 3.1** od Franka Wena. Na tieto vzorky sa vzťahuje [licencia MIT](public/FluidR3-MIT.txt).

Licenčné texty k zvukovej banke a použitým knižniciam sú súčasťou prenosného súboru `Klavir.html`. Vo webovej verzii ich nájdeš v súbore `LICENSES.txt`.
