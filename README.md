<div align="center">

# F1 Race Analyzer

A Formula 1 data analysis project built with Node.js. It covers XML/JSON processing, web scraping, open data, LLM driver comparisons, gRPC, named pipes, an event bus with RabbitMQ, and a full web app that pulls these sources together.

![Node.js](https://img.shields.io/badge/Node.js-runtime-5FA04E?logo=nodedotjs&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-language-F7DF1E?logo=javascript&logoColor=black)
![Express](https://img.shields.io/badge/Express-web_app-000000?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-database-003B57?logo=sqlite&logoColor=white)
![Puppeteer](https://img.shields.io/badge/Puppeteer-scraping-40B5A4?logo=puppeteer&logoColor=white)
![gRPC](https://img.shields.io/badge/gRPC-RPC-244C5A?logo=grpc&logoColor=white)
![RabbitMQ](https://img.shields.io/badge/RabbitMQ-event_bus-FF6600?logo=rabbitmq&logoColor=white)
![Chart.js](https://img.shields.io/badge/Chart.js-charts-FF6384?logo=chartdotjs&logoColor=white)
![OpenRouter](https://img.shields.io/badge/OpenRouter-LLM-6566F1?logo=openai&logoColor=white)

</div>

## Overview

F1 Race Analyzer is a student project for the **TIDS** course (FERI, 3rd year). Each assignment adds a different data source or communication technology. The data is about Formula 1 drivers, races, results and pit stops, mostly from the 2024 season. The final web application collects data from several external sources, saves it in SQLite, refreshes it on a schedule and shows it in a browser dashboard.

The repository is split into eight assignments. Each one has its own folder and README:

- [Assignment 1 – XML and JSON](assignment-01-xml-json/README.md): terminal app that reads drivers, races and results from XML, filters them and exports the selection to JSON and XML.
- [Assignment 2 – Parser](assignment-02-parser/README.md): Puppeteer scraper that reads the 2024 driver standings from formula1.com and saves them to `standings.json`.
- [Assignment 3 – Open data](assignment-03-open-data/README.md): web app showing monthly temperatures in Slovenia from SURS/OPSI open data in PC-Axis format, with Chart.js charts.
- [Assignment 4 – LLM](assignment-04-llm/README.md): web app that compares two drivers and gets an AI analysis through OpenRouter.
- [Assignment 5 – gRPC](assignment-05-grpc/README.md): gRPC server and client with simple RPCs and server-side streaming of driver data.
- [Assignment 6 – Web app](assignment-06-web-app/README.md): Express + SQLite web application that combines scraping, a REST API (OpenF1), gRPC and an LLM, with scheduled data refresh.
- [Assignment 7 – Named pipes](assignment-07-named-pipes/README.md): console client/server app that talks over a Windows named pipe using line-delimited JSON messages.
- [Assignment 8 – Event bus](assignment-08-event-bus/README.md): web server and worker that communicate through RabbitMQ, with results sent back to the browser over Server-Sent Events.

## Main Features

- XML parsing, filtering by driver, race or date, and export to JSON and XML.
- Web scraping of the official F1 driver standings with Puppeteer.
- Open data visualisation (SURS weather statistics in PC-Axis format) with charts, tables and summary cards.
- AI driver comparison through OpenRouter, with structured JSON answers in Slovenian.
- gRPC contract (`.proto`) with unary RPCs and server-side streaming.
- Web dashboard with standings, race results, driver comparison and pit stop statistics.
- Data from four external sources (scraper, OpenF1 REST API, gRPC service, LLM), stored in SQLite and refreshed on a schedule.
- Search history, filters, source status indicators and a manual **Refresh data** button.
- Windows named pipe communication with reconnect and timeout handling.
- Asynchronous comparison requests over RabbitMQ with a separate worker process.

## Tech Stack

| Layer         | Technology                                                    |
| ------------- | ------------------------------------------------------------- |
| Runtime       | Node.js (22+ / 24), JavaScript (ES modules and CommonJS)      |
| Frontend      | HTML, CSS, vanilla JavaScript, Chart.js                       |
| Backend       | Express 5, built-in `http`, `net`, `readline` modules         |
| Database      | SQLite (`node:sqlite`)                                        |
| Data formats  | XML (`fast-xml-parser`), JSON, PC-Axis                        |
| Scraping      | Puppeteer                                                     |
| External APIs | OpenF1 REST API, OpenRouter LLM API                           |
| RPC / IPC     | gRPC (`@grpc/grpc-js`, `@grpc/proto-loader`), Windows named pipes |
| Messaging     | RabbitMQ (`amqplib`), Server-Sent Events                      |

## Repository Layout

```text
.
├── assignment-01-xml-json/     XML → JSON/XML filtering (terminal)
├── assignment-02-parser/       Puppeteer scraper for F1 standings
├── assignment-03-open-data/    SURS open data (PC-Axis) + Chart.js
├── assignment-04-llm/          AI driver comparison (OpenRouter)
├── assignment-05-grpc/         gRPC server and client
├── assignment-06-web-app/      Final web app (Express + SQLite)
│   ├── grpc-service/           gRPC service for races and results
│   ├── sources/                Scraper, OpenF1, gRPC client, LLM
│   ├── public/                 Frontend (HTML/CSS/JS)
│   └── data/                   SQLite database (f1.db)
├── assignment-07-named-pipes/  Named pipe client and server
├── assignment-08-event-bus/    RabbitMQ server, worker and web UI
├── docs/
│   ├── img/
│   │   └── WebApp_IMG01.png
│   ├── Diagram_2026-10-11.png
│   └── Project-documentation_2026-10-11.pdf
└── README.md                   Project overview
```

## Quick Start

### 1. Requirements

- Node.js 22.13 or newer (Node.js 24 recommended)
- Internet connection for the scraper, OpenF1 and OpenRouter
- Docker with a RabbitMQ container for assignment 8

On Windows, if PowerShell blocks `npm.ps1`, use `npm.cmd` instead of `npm`.

### 2. Configure the environment

Assignments 4 and 6 need an OpenRouter API key:

```powershell
cd assignment-06-web-app
Copy-Item .env.example .env
```

```text
OPENROUTER_API_KEY=your_openrouter_key
```

The `.env` files are ignored by Git. The key is only used on the server.

### 3. Run the main web app (assignment 6)

```powershell
cd assignment-06-web-app
npm install
```

Terminal 1, start the gRPC service:

```powershell
npm run grpc
```

Terminal 2, start the web app:

```powershell
npm start
```

Then open http://localhost:3000. The SQLite database `data/f1.db` is created on first start.

### 4. Run other assignments

| Assignment | Commands |
| --- | --- |
| 1 – XML/JSON | `cd assignment-01-xml-json; npm install; npm start` |
| 2 – Parser | `cd assignment-02-parser; npm install; npm start` |
| 3 – Open data | `cd assignment-03-open-data; npm install; npm start` → http://127.0.0.1:3000 |
| 4 – LLM | `cd assignment-04-llm; npm install; npm start` → http://localhost:3000 |
| 5 – gRPC | `npm install`, then `npm run server` and `npm run client` in two terminals |
| 7 – Named pipes | `npm run server` and `npm run client` in two terminals |
| 8 – Event bus | `docker start f1-rabbitmq`, `npm install`, then `npm run server` and `npm run worker` → http://localhost:3000 |

Each assignment README has more details and examples.

## Data Sources

| Source | Technology | Used in |
| --- | --- | --- |
| Local XML (drivers, races, results) | XML parsing | 1, 6 (via gRPC) |
| [formula1.com](https://www.formula1.com/en/results/2024/drivers) | Web scraping (Puppeteer) | 2, 4, 5, 6, 7, 8 |
| [SURS / OPSI table 0156101S](https://podatki.gov.si/dataset/surs0156101s) | PC-Axis open data | 3 |
| [OpenF1](https://openf1.org) | REST API | 6 |
| [OpenRouter](https://openrouter.ai) | LLM API | 4, 6 |

The XML data in assignment 1 is demo data and not official results.

## Architecture

![Architecture diagram](docs/Diagram_2026-10-11.png)

## Screenshots

![F1 Race Analyzer Web App – Driver Standings](docs/img/WebApp_IMG01.png)

## Useful Links

- [Project documentation (PDF)](docs/Project-documentation_2026-10-11.pdf)
- [Architecture diagram](docs/Diagram_2026-10-11.png)
- [Assignment 1 README](assignment-01-xml-json/README.md)
- [Assignment 2 README](assignment-02-parser/README.md)
- [Assignment 3 README](assignment-03-open-data/README.md)
- [Assignment 4 README](assignment-04-llm/README.md)
- [Assignment 5 README](assignment-05-grpc/README.md)
- [Assignment 6 README](assignment-06-web-app/README.md)
- [Assignment 7 README](assignment-07-named-pipes/README.md)
- [Assignment 8 README](assignment-08-event-bus/README.md)
- [Environment template](assignment-06-web-app/.env.example)

## Authors

- VOLLMEIER ANEJ
