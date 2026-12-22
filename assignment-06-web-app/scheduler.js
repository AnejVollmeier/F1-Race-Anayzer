const db = require("./db");
const { scrapeStandings } = require("./sources/scraper");
const { fetchPitStops } = require("./sources/openf1");
const { fetchRaceData } = require("./sources/grpc-client");

const HOUR = 60 * 60 * 1000;

// Vsak vir ima svojo funkcijo za pridobivanje, shranjevanje in interval osveževanja.
const sources = {
  scraping: {
    interval: 6 * HOUR,
    async refresh() {
      db.saveDrivers(await scrapeStandings());
    },
  },
  rest: {
    interval: 12 * HOUR,
    async refresh() {
      db.savePitStops(await fetchPitStops());
    },
  },
  grpc: {
    interval: 1 * HOUR,
    async refresh() {
      db.saveRaceData(await fetchRaceData());
    },
  },
};

const running = new Set();

async function refreshSource(name) {
  // Isti vir ne osvežujemo dvakrat hkrati.
  if (running.has(name)) return;
  running.add(name);
  try {
    await sources[name].refresh();
    db.markSuccess(name);
    console.log(`Vir ${name} osvežen.`);
  } catch (error) {
    // Ob napaki ostanejo v bazi zadnji uspešno pridobljeni podatki.
    db.markError(name, error.message);
    console.error(`Vir ${name} ni uspel: ${error.message}`);
  } finally {
    running.delete(name);
  }
}

function refreshAll() {
  return Promise.all(Object.keys(sources).map(refreshSource));
}

function startScheduler() {
  refreshAll();
  for (const [name, source] of Object.entries(sources)) {
    setInterval(() => refreshSource(name), source.interval);
  }
}

function isRefreshing() {
  return running.size > 0;
}

module.exports = { startScheduler, refreshAll, isRefreshing };
