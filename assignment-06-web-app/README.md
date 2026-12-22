# TIDS – Naloga 6: Spletna aplikacija F1 Race Analyzer

Spletna aplikacija v Node.js (Express), SQLite (`node:sqlite`) in čistem HTML/CSS/JS združuje podatke iz štirih zunanjih virov z različnimi tehnologijami ter zagotavlja njihovo redno osveževanje.

## Zunanji viri in osveževanje

| Vir | Tehnologija | Podatki | Osveževanje |
| --- | --- | --- | --- |
| `formula1.com` | Web scraping (Puppeteer) | Lestvica voznikov sezone 2024 | Ob zagonu in vsakih 6 ur |
| OpenF1 (`api.openf1.org`) | REST API | Postanki v boksih na dirkah sezone 2024 | Ob zagonu in vsakih 12 ur |
| `grpc-service/` | gRPC (`localhost:50052`) | Dirke in rezultati (XML iz naloge 1) | Ob zagonu in vsako uro |
| OpenRouter | LLM API | Primerjava in analiza dveh voznikov | Ob zahtevi (shranjeno 24 ur) |

Podatki se shranjujejo v lokalno bazo SQLite (`data/f1.db`), ki se ustvari samodejno ob prvem zagonu. Če kateri izmed virov začasno ni dosegljiv, ostanejo v bazi zadnji uspešno pridobljeni podatki. V glavi aplikacije je prikazano stanje vseh virov in gumb **Osveži podatke** za ročno osvežitev.

## Funkcionalnosti vmesnika

- **Lestvica:** iskanje po imenu, filtriranje po ekipi in narodnosti, samodejno shranjevanje zgodovine iskanja v SQLite ter brisanje posameznih vnosov ali celotne zgodovine.
- **Dirke in rezultati:** pregled rezultatov dirk iz gRPC storitve s filtriranjem po dirki, vozniku in statusu (`Finished`, `DNF`).
- **Primerjava:** izbira dveh voznikov, tabelarični prikaz razlik in analiza z LLM.
- **Postanki v boksih:** izbira dirke in filtriranje po ekipi, statistika (število postankov, najhitrejši postanek, povprečen čas), graf najhitrejšega postanka vsakega voznika (Chart.js) in tabela vseh postankov.

## Namestitev in zagon

Potrebuješ Node.js 22.13 ali novejši. Za delovanje LLM analize kopiraj `.env.example` v `.env` in vpiši svoj ključ `OPENROUTER_API_KEY`:

```powershell
cd assignment-06-web-app
Copy-Item .env.example .env
```

Namesti odvisnosti:

```powershell
npm install
```

Če PowerShell blokira `npm.ps1`, uporabi `npm.cmd`.

Aplikacijo zaženeš v dveh terminalih iz mape `assignment-06-web-app`:

1. Terminal 1 – zagon gRPC storitve:

```powershell
npm run grpc
```

2. Terminal 2 – zagon spletne aplikacije:

```powershell
npm start
```

Nato v brskalniku odpri `http://localhost:3000`.
