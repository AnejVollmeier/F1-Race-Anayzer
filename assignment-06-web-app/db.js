const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const dataFolder = path.join(__dirname, "data");
fs.mkdirSync(dataFolder, { recursive: true });
const db = new DatabaseSync(path.join(dataFolder, "f1.db"));

db.exec(`
  CREATE TABLE IF NOT EXISTS drivers (
    position INTEGER PRIMARY KEY,
    driver TEXT NOT NULL,
    nationality TEXT NOT NULL,
    team TEXT NOT NULL,
    points REAL NOT NULL
  );
  DROP TABLE IF EXISTS weather;
  CREATE TABLE IF NOT EXISTS pit_races (
    session_key INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    date TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS pit_stops (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_key INTEGER NOT NULL,
    driver TEXT NOT NULL,
    team TEXT NOT NULL,
    lap INTEGER,
    duration REAL NOT NULL
  );
  CREATE TABLE IF NOT EXISTS races (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    circuit TEXT NOT NULL,
    country TEXT NOT NULL,
    date TEXT NOT NULL,
    laps INTEGER NOT NULL,
    length_km REAL NOT NULL
  );
  CREATE TABLE IF NOT EXISTS race_drivers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    team TEXT NOT NULL,
    country TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS results (
    id TEXT PRIMARY KEY,
    race_id TEXT NOT NULL,
    driver_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    points INTEGER NOT NULL,
    fastest_lap TEXT,
    status TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS llm_analyses (
    first_driver TEXT NOT NULL,
    second_driver TEXT NOT NULL,
    analysis_type TEXT NOT NULL,
    result TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (first_driver, second_driver, analysis_type)
  );
  CREATE TABLE IF NOT EXISTS search_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    query TEXT NOT NULL,
    team TEXT NOT NULL,
    nationality TEXT NOT NULL,
    searched_at TEXT NOT NULL,
    UNIQUE (query, team, nationality)
  );
  CREATE TABLE IF NOT EXISTS source_status (
    source TEXT PRIMARY KEY,
    updated_at TEXT,
    error TEXT
  );
  DELETE FROM source_status WHERE source = 'pcaxis';
`);

// Več zapisov shranimo v eni transakciji: uspejo vsi ali noben.
function transaction(work) {
  db.exec("BEGIN");
  try {
    work();
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function now() {
  return new Date().toISOString();
}

// ---------- Stanje virov ----------

function markSuccess(source) {
  db.prepare(
    `INSERT INTO source_status (source, updated_at, error) VALUES (?, ?, NULL)
     ON CONFLICT (source) DO UPDATE SET updated_at = excluded.updated_at, error = NULL`,
  ).run(source, now());
}

function markError(source, message) {
  db.prepare(
    `INSERT INTO source_status (source, error) VALUES (?, ?)
     ON CONFLICT (source) DO UPDATE SET error = excluded.error`,
  ).run(source, message);
}

function getStatus() {
  return db.prepare("SELECT source, updated_at, error FROM source_status").all();
}

// ---------- Lestvica (web scraping) ----------

function saveDrivers(drivers) {
  transaction(() => {
    db.exec("DELETE FROM drivers");
    const insert = db.prepare(
      "INSERT INTO drivers (position, driver, nationality, team, points) VALUES (?, ?, ?, ?, ?)",
    );
    for (const d of drivers) {
      insert.run(d.position, d.driver, d.nationality, d.team, d.points);
    }
  });
}

function getDrivers({ search = "", team = "", nationality = "" } = {}) {
  return db
    .prepare(
      `SELECT * FROM drivers
       WHERE driver LIKE ? AND (? = '' OR team = ?) AND (? = '' OR nationality = ?)
       ORDER BY position`,
    )
    .all(`%${search}%`, team, team, nationality, nationality);
}

function getDriver(name) {
  return db.prepare("SELECT * FROM drivers WHERE driver = ?").get(name);
}

function getDriverFilters() {
  const teams = db
    .prepare("SELECT DISTINCT team FROM drivers ORDER BY team")
    .all()
    .map((row) => row.team);
  const nationalities = db
    .prepare("SELECT DISTINCT nationality FROM drivers ORDER BY nationality")
    .all()
    .map((row) => row.nationality);
  return { teams, nationalities };
}

// ---------- Postanki v boksih (REST API OpenF1) ----------

function savePitStops({ races, stops }) {
  transaction(() => {
    db.exec("DELETE FROM pit_races; DELETE FROM pit_stops;");
    const insertRace = db.prepare(
      "INSERT INTO pit_races (session_key, name, date) VALUES (?, ?, ?)",
    );
    for (const r of races) insertRace.run(r.sessionKey, r.name, r.date);
    const insertStop = db.prepare(
      "INSERT INTO pit_stops (session_key, driver, team, lap, duration) VALUES (?, ?, ?, ?, ?)",
    );
    for (const s of stops) {
      insertStop.run(s.sessionKey, s.driver, s.team, s.lap, s.duration);
    }
  });
}

function getPitRaces() {
  return db.prepare("SELECT * FROM pit_races ORDER BY date").all();
}

function getPitTeams(sessionKey) {
  return db
    .prepare("SELECT DISTINCT team FROM pit_stops WHERE session_key = ? ORDER BY team")
    .all(sessionKey)
    .map((row) => row.team);
}

function getPitStops(sessionKey, team = "") {
  return db
    .prepare(
      `SELECT driver, team, lap, duration FROM pit_stops
       WHERE session_key = ? AND (? = '' OR team = ?)
       ORDER BY duration`,
    )
    .all(sessionKey, team, team);
}

// ---------- Dirke in rezultati (gRPC) ----------

function saveRaceData({ races, drivers, results }) {
  transaction(() => {
    db.exec("DELETE FROM races; DELETE FROM race_drivers; DELETE FROM results;");
    const insertRace = db.prepare(
      "INSERT INTO races (id, name, circuit, country, date, laps, length_km) VALUES (?, ?, ?, ?, ?, ?, ?)",
    );
    for (const r of races) {
      insertRace.run(r.id, r.name, r.circuit, r.country, r.date, r.laps, r.circuitLengthKm);
    }
    const insertDriver = db.prepare(
      "INSERT INTO race_drivers (id, name, team, country) VALUES (?, ?, ?, ?)",
    );
    for (const d of drivers) {
      insertDriver.run(d.id, `${d.firstName} ${d.lastName}`, d.team, d.country);
    }
    const insertResult = db.prepare(
      "INSERT INTO results (id, race_id, driver_id, position, points, fastest_lap, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
    );
    for (const r of results) {
      insertResult.run(r.id, r.raceId, r.driverId, r.position, r.points, r.fastestLap, r.status);
    }
  });
}

function getRaces() {
  return db.prepare("SELECT * FROM races ORDER BY date").all();
}

function getRaceDrivers() {
  return db.prepare("SELECT id, name FROM race_drivers ORDER BY name").all();
}

function getResults({ raceId = "", driverId = "", status = "" } = {}) {
  return db
    .prepare(
      `SELECT results.id, races.name AS race, races.date, race_drivers.name AS driver,
              race_drivers.team, results.position, results.points,
              results.fastest_lap, results.status
       FROM results
       JOIN races ON races.id = results.race_id
       JOIN race_drivers ON race_drivers.id = results.driver_id
       WHERE (? = '' OR results.race_id = ?)
         AND (? = '' OR results.driver_id = ?)
         AND (? = '' OR results.status = ?)
       ORDER BY races.date, results.position`,
    )
    .all(raceId, raceId, driverId, driverId, status, status);
}

// ---------- LLM analize ----------

function getAnalysis(first, second, type, maxAgeMs) {
  const row = db
    .prepare(
      "SELECT result, created_at FROM llm_analyses WHERE first_driver = ? AND second_driver = ? AND analysis_type = ?",
    )
    .get(first, second, type);
  if (!row || Date.now() - Date.parse(row.created_at) > maxAgeMs) return null;
  return { ...JSON.parse(row.result), createdAt: row.created_at };
}

function saveAnalysis(first, second, type, result) {
  db.prepare(
    `INSERT INTO llm_analyses (first_driver, second_driver, analysis_type, result, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (first_driver, second_driver, analysis_type)
     DO UPDATE SET result = excluded.result, created_at = excluded.created_at`,
  ).run(first, second, type, JSON.stringify(result), now());
}

// ---------- Zgodovina iskanja ----------

function addHistory(query, team, nationality) {
  // Ponovljeno iskanje ne doda novega vnosa, samo posodobi čas.
  db.prepare(
    `INSERT INTO search_history (query, team, nationality, searched_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (query, team, nationality) DO UPDATE SET searched_at = excluded.searched_at`,
  ).run(query, team, nationality, now());
}

function getHistory() {
  return db
    .prepare("SELECT * FROM search_history ORDER BY searched_at DESC LIMIT 20")
    .all();
}

function deleteHistory(id) {
  return db.prepare("DELETE FROM search_history WHERE id = ?").run(id).changes;
}

function clearHistory() {
  db.exec("DELETE FROM search_history");
}

module.exports = {
  markSuccess,
  markError,
  getStatus,
  saveDrivers,
  getDrivers,
  getDriver,
  getDriverFilters,
  savePitStops,
  getPitRaces,
  getPitTeams,
  getPitStops,
  saveRaceData,
  getRaces,
  getRaceDrivers,
  getResults,
  getAnalysis,
  saveAnalysis,
  addHistory,
  getHistory,
  deleteHistory,
  clearHistory,
};
