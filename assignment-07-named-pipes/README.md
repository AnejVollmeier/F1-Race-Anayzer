# Naloga 7 – Poimenovane cevi

Konzolna aplikacija F1 Race Analyzer omogoča pregled, iskanje in primerjavo rezultatov voznikov Formule 1 iz sezone 2024. Strežnik ob zagonu prebere podatke iz [obstoječe lestvice](../assignment-02-parser/data/standings.json), odjemalec pa jih prejme prek poimenovane cevi.

## Tehnologije in komunikacija

Aplikacija uporablja Node.js in JavaScript (CommonJS). Vgrajeni modul `net` vzpostavi povezavo, `readline` sprejema vnos v terminalu, `fs` in `path` pa strežniku omogočata branje datoteke.

Poimenovana cev je lokalni dvosmerni podatkovni tok med procesoma. Strežnik na Windows posluša na `\\.\pipe\f1-race-analyzer`. Odjemalec pošlje zahtevo s poljem `action` in po isti povezavi prejme odgovor. Obe strani pošljeta vsako JSON sporočilo v eni vrstici in mu dodata `\n`. Medpomnilnik zadrži nedokončano vrstico do prejema njenega preostanka. Ob napaki strežnik vrne `success: false` in opis v polju `error`.

## Funkcionalnosti

| Izbira | Zahteva | Rezultat |
| --- | --- | --- |
| 1 | `GetDrivers` | Seznam vseh 24 voznikov z imenom, ekipo, uvrstitvijo in točkami. |
| 2 | `GetDriver` | Rezultat voznika po polnem imenu. |
| 3 | `CompareDrivers` | Rezultata dveh različnih voznikov, absolutni razliki v točkah in uvrstitvah ter ime bolje uvrščenega. |
| 4 | `GetTeamStats` | Število voznikov ekipe, vsota in povprečje njihovih točk ter najbolje uvrščeni voznik. |

Imena voznikov in ekip lahko vneseš z velikimi ali malimi črkami. Pri ekipi uporabi polno ime iz lestvice, na primer `McLaren Mercedes`. Izračuni veljajo za voznike iz uporabljene lestvice F1 2024. Uradno konstruktorsko prvenstvo ima ločeno lestvico.

## Zagon na Windows

V dveh terminalih se iz korena projekta premakni v mapo naloge.

```powershell
cd assignment-07-named-pipes
```

V prvem terminalu zaženi strežnik.

```powershell
npm run server
```

V drugem terminalu zaženi odjemalca.

```powershell
npm run client
```

Če cev še ni na voljo ali se povezava prekine, odjemalec približno vsaki dve sekundi poskusi znova. Če odgovora ne prejme v petih sekundah, zapre povezavo in se poskusi ponovno povezati. Po vzpostavitvi povezave prikaže meni. Z vnosom `0` lahko izstopiš tudi med čakanjem.

## Primer sporočil

Zahteva za rezultat Maxa Verstappna.

```json
{"action":"GetDriver","driver":"Max Verstappen"}
```

Odgovor strežnika.

```json
{"success":true,"data":{"driver":"Max Verstappen","team":"Red Bull Racing Honda RBPT","position":1,"points":437}}
```
