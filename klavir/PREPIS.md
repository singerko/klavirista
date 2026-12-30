# Pokyn pre ChatGPT pri ďalšej fotografii

Prilož fotografiu alebo viac strán v správnom poradí a tento súbor. Ak sú poruke, prilož aj FORMAT.md a piano.schema.json. Nasledujúci text môžeš použiť samostatne.

---

Prepíš len priložené noty do súboru `skladba.piano.json` vo formáte Piano v1. Vráť stiahnuteľný UTF-8 JSON bez komentárov, bez vlastných polí a bez sprievodného textu v súbore. Nič nedopĺň z pamäti ani internetu. Ak sa časť nedá vôbec prečítať, označ medzeru v review a povedz mi, ktorý výrez odfotiť znova. Nerob z medzery potvrdenú pomlčku.

Použi presne túto štruktúru. Čísla a názvy sú len príklad.

```json
{
  "version": 1,
  "title": "Názov",
  "meter": [3, 4],
  "tempos": [[1, 84, "Pokojne"]],
  "order": [[1, 1, 1]],
  "bars": [{"id": 1, "L": [[0, 3, "C3", 55, 0.76], [1, 1, "E3 G3", 49, 0.64], [2, 1, "E3 C4", 45, 0.52]], "R": [[0, 1, "G4", 72], [1, 0.5, "A4", 65], [1.5, 1.5, "E5", 69]], "pedal": [[0.06, 2.8]]}],
  "review": []
}
```

- Začni kontrolou kľúčov, predznamenaní, metra, tempa, prípadného predtaktia, repetícií a viazania. Čísluj takty súvisle od 1. Predtaktie má vlastné id a voliteľné pole length v takte. Pri zmene metra urob samostatné súbory.
- L a R označujú ruky. V každej ruke zapisuj `[začiatok_v_takte_od_0, notová_dĺžka, "tóny", sila_1_až_127, držanie, čísla_prstov]`. Posledné dve položky sú voliteľné, držanie je najviac notová dĺžka. Prstoklad uveď iba ak je zreteľný a spolu s držaním, napr. `[0,1,"C4 E4",64,0.9,[1,3]]`. Nevymýšľaj prstoklad. Prázdna ruka má [].
- Čas vždy meraj v štvrťových notách. Štvrťová = 1, osmina = 0.5. Akord je jeden reťazec s medzerami. Používaj anglické výšky s oktávou, # a b. Stredné C = C4, slovenské H = B, slovenské B = Bb. Započítaj predznamenania aj dočasné posuvky. Viazané rovnaké tóny spoj cez taktovú čiaru, pomlčky vyjadri odstupom. Pedál je pole dvojíc [začiatok, koniec] od začiatku taktu. Pri skokoch ľavej ruky rozlíš skoršie pustenie klávesu od doznievania cez pedál.
- Tempos sú vzostupné trojice [od taktu, štvrťové BPM, označenie], prvá od 1. Order sú trojice [od taktu, po takt vrátane, počet prehratí]. Nezdvojuj repetície aj v zozname bars. Odhady a neisté miesta uveď napr. ako `{"bar":1,"hand":"R","at":0,"message":"Tempo je odhad."}` v poli review. Pri viazaní cez skok rozpíš príslušné takty samostatne.
- Skontroluj dĺžky, polohy a oktávy oboch rúk, prekrytia toho istého klávesu, prechody cez riadky aj poradie po rozbalení. Ak dostaneš schému a validátor, použi ich. V odpovedi mimo JSON stručne uveď počet taktov pred a po opakovaniach a čo treba overiť.
