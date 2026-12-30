# Formát skladby Piano v1

Súbor UTF-8 s príponou `.piano.json` obsahuje len dáta. Jeho štruktúru opisuje `piano.schema.json` (JSON Schema 2020-12), hudobné pravidlá nižšie a `starter/timeline.ts`. Pred volaním `compile` treba overiť schému. Verzia 1 používa rovnaké metrum po celú skladbu.

## Najmenší užitočný príklad

```json
{
  "version": 1,
  "title": "Valčík svetlušiek – tretí takt",
  "meter": [3, 4],
  "tempos": [[1, 84, "Pokojne"]],
  "order": [[1, 1, 1]],
  "bars": [{"id": 1, "L": [[0, 3, "C3", 55, 0.76], [1, 1, "E3 G3", 49, 0.64], [2, 1, "E3 C4", 45, 0.52]], "R": [[0, 1, "G4", 72], [1, 0.5, "A4", 65], [1.5, 1.5, "E5", 69]], "pedal": [[0.06, 2.8]]}]
}
```

Na prvej dobe naraz zaznejú ľavé C3 a pravé G4. Potom ľavá ruka pustí C3, ktorého zvuk podrží pedál. Na druhej dobe zahraj E3 a G3 spolu, na tretej E3 a C4. Každé opätovné stlačenie dostane samostatné ID.

## Hlavička a poradie

- `bars` sú zdrojové takty v poradí od 1 bez medzier. `id` je index + 1. Všetky musia byť zahrnuté v prehrávaní. Prázdny takt má `"L":[],"R":[]`.
- Jednotkou času je vždy **štvrťová nota**. Celá = 4, polovica = 2, bodkovaná štvrťová = 1.5, osmina = 0.5, šestnástina = 0.25, osminová triola = 0.333333. Ukladaj čísla. Pri spracovaní každý čas alebo dĺžku zaokrúhli na najbližší dielik z 960 na štvrťovú. Počítaj od absolútneho začiatku taktu.
- `meter:[n,d]` dáva bežnú dĺžku taktu `n*4/d`. Napríklad 6/8 má dĺžku 3. Voliteľné `length` v takte skracuje alebo predlžuje jeho skutočnú dĺžku, napríklad pre predtaktie. Počítadlo zobrazuje jednotky menovateľa v medziach skutočnej dĺžky.
- `tempos` sú trojice `[od_taktu, štvrťových_za_minútu, označenie]`. Prvá začína taktom 1. Ďalšie sú vzostupné, odkazujú na existujúce takty a platia od ich začiatku. Pri návrate v repetícii použi tempo príslušného zdrojového taktu. Pri označení bodkovaná štvrťová = 60 vlož 90.
- `order` je postupnosť úsekov `[prvý_takt, posledný_takt_vrátane, počet_prehraní]`. Napr. `[[1,2,1],[3,18,2],[19,26,2]]`. Pri odlišných koncovkách použi viac úsekov v skutočnom poradí. Výskyt taktu jednoznačne určuje dvojica (id, číslo návštevy od 1). Interný index výskytu od 0.
- Voliteľné `review` obsahuje upozornenia `{"bar":22,"hand":"R","at":2.5,"message":"Prstoklad je odhad."}`. Zobraz ich pred prehrávaním a umožni skok na miesto. Žiadne upozornenie nesmie potichu upraviť notu.

## Udalosti

Každá položka poľa `L` (ľavá ruka) alebo `R` (pravá ruka) má tvar

```text
[start, length, pitches, velocity, hold?, fingers?]
```

| Pole | Význam |
|---|---|
| start | Od začiatku zdrojového taktu, od 0, striktne pred jeho koncom. |
| length | Kladná notová dĺžka, aj cez taktovú čiaru. |
| pitches | Jeden tón alebo súčasný akord, napr. "C#4 E4 A4". Tóny oddeľ jednou medzerou. |
| velocity | Sila úderu 1 až 127. Neistú dynamiku odhadni konzistentne. |
| hold | Reálne trvanie stlačenia. Ak chýba, použije sa length. Musí byť kladné a najviac length. |
| fingers | Nepovinné pole čísel 1 až 5 v poradí tónov, palec = 1 na oboch rukách. Pri použití vyplň aj hold. Bez známeho prstokladu ho vynechaj. |

Pre odlišnú dĺžku, prstoklad alebo silu tónov v akorde použi samostatné udalosti s rovnakým začiatkom. Začiatočné pomlčky a medzery medzi tónmi sú implicitné. Hlasy jednej ruky sa môžu prekrývať. Súčasné držanie rovnakého fyzického klávesu dvoma udalosťami odmietni aj pri enharmonickej zámene. Postupnosť uvoľni a znovu stlač v rovnakom okamihu je platná.

V súbore sú vedecké názvy výšok s medzinárodným B. Používaj A–G, voliteľné # alebo b a jednu číslicu oktávy. A0 až C8 zodpovedá MIDI 21 až 108. C4 = 60, A4 = 69. V slovenskom zobrazení B4 = H4 a Bb4 = B4, prípadne zobraziť A♯4 podľa režimu. E#5 zodpovedá F5. Zachovaj pôvodný zápis pre detail, vrátane predznamenaní započítaných do výšky. Reťazec H4 do súboru nepatrí.

Viazanie rovnakej výšky spoj do jednej udalosti vrátane pokračovania v ďalšom takte. Frázovací oblúčik nad rôznymi tónmi ich nespája. Tón ani pedál nesmie presiahnuť koniec prehrávania alebo nespojitý skok na iný úsek. Pri viazaní cez odlišné koncovky rozpíš potrebné takty samostatne.

## Pedál a zvuk

`pedal` je voliteľné pole dvojíc `[down, up]`. Obe čísla sú pozície od začiatku taktu, druhé je okamih uvoľnenia. Intervaly sú zoradené, neprekrývajú sa a môžu siahať do nasledujúceho súvislého taktu. Neprítomnosť poľa znamená, že v danom takte nezačína nový interval.

`keyUp = start + hold`. V intervale `down <= keyUp < up` začne zvuk doznievať až v čase `up`, inak pri `keyUp`. Počas doznievania kláves nesvieti. Hodnota `writtenEnd` slúži na uchovanie notového zápisu. Dĺžku farebného pruhu určuje držanie klávesu. Samotné trvanie samplu alebo MP3 nikdy neurčuje polohu pruhu.

## Rozsah prvej verzie

Najviac 4 096 zdrojových taktov, 10 000 výskytov po rozbalení, po 100 000 jednotlivých tónov a intervalov pedála. Pri prekročení spracovanie ukonči už počas rozbaľovania. Zmeny metra, ozdoby bez určenej dĺžky a plynulé ritardando nie sú samostatné príkazy v1. Pri zmene metra dodaj viac súborov. Odhadnuté ozdoby alebo tempo zdokumentuj v review.
