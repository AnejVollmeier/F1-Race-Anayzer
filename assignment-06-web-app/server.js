const path = require("path");
const express = require("express");
const db = require("./db");
const scheduler = require("./scheduler");
const { analyzeDrivers, analysisTypes } = require("./sources/llm");

try {
  process.loadEnvFile(path.join(__dirname, ".env"));
} catch (error) {
  if (error.code !== "ENOENT") console.error("Datoteke .env ni mogoče prebrati.");
}

const app = express();
app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(__dirname, "public")));
app.get("/chart.js", (req, res) =>
  res.sendFile(path.join(__dirname, "node_modules/chart.js/dist/chart.umd.js")),
);

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

// ---------- Stanje virov ----------

app.get("/api/status", (req, res) => {
  res.json({
    sources: db.getStatus(),
    refreshing: scheduler.isRefreshing(),
    llmKey: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
  });
});

app.post("/api/refresh", async (req, res) => {
  await scheduler.refreshAll();
  res.json({ sources: db.getStatus() });
});

// ---------- Lestvica in zgodovina iskanja ----------

app.get("/api/drivers/filters", (req, res) => {
  res.json(db.getDriverFilters());
});

app.get("/api/drivers", (req, res) => {
  const filters = {
    search: text(req.query.search),
    team: text(req.query.team),
    nationality: text(req.query.nationality),
  };
  // Iskanje z vsaj enim pogojem shranimo v zgodovino.
  if (req.query.save === "1" && (filters.search || filters.team || filters.nationality)) {
    db.addHistory(filters.search, filters.team, filters.nationality);
  }
  res.json(db.getDrivers(filters));
});

app.get("/api/history", (req, res) => {
  res.json(db.getHistory());
});

app.delete("/api/history/:id", (req, res) => {
  const deleted = db.deleteHistory(Number(req.params.id));
  if (!deleted) return res.status(404).json({ error: "Vnos ne obstaja." });
  res.status(204).end();
});

app.delete("/api/history", (req, res) => {
  db.clearHistory();
  res.status(204).end();
});

// ---------- Dirke in rezultati ----------

app.get("/api/races", (req, res) => {
  res.json({ races: db.getRaces(), drivers: db.getRaceDrivers() });
});

app.get("/api/results", (req, res) => {
  res.json(
    db.getResults({
      raceId: text(req.query.race),
      driverId: text(req.query.driver),
      status: text(req.query.status),
    }),
  );
});

// ---------- Primerjava in LLM ----------

app.post("/api/compare", async (req, res) => {
  const first = db.getDriver(text(req.body?.firstDriver));
  const second = db.getDriver(text(req.body?.secondDriver));
  const type = text(req.body?.analysisType);

  if (!first || !second || !Object.hasOwn(analysisTypes, type)) {
    return res.status(400).json({ error: "Izberi dva voznika in vrsto analize." });
  }
  if (first.driver === second.driver) {
    return res.status(400).json({ error: "Izberi dva različna voznika." });
  }

  // Shranjena analiza velja 24 ur, nato jo LLM pripravi na novo.
  let analysis = db.getAnalysis(first.driver, second.driver, type, 24 * 60 * 60 * 1000);
  if (!analysis) {
    try {
      const result = await analyzeDrivers(first, second, type);
      db.saveAnalysis(first.driver, second.driver, type, result);
      db.markSuccess("llm");
      analysis = { ...result, createdAt: new Date().toISOString() };
    } catch (error) {
      // Tabelo primerjave vrnemo tudi, če LLM ne uspe.
      db.markError("llm", error.message);
      return res.json({ first, second, analysisError: error.message });
    }
  }
  res.json({ first, second, analysis });
});

// ---------- Postanki v boksih ----------

app.get("/api/pitstops/races", (req, res) => {
  res.json(db.getPitRaces());
});

app.get("/api/pitstops", (req, res) => {
  const sessionKey = Number(req.query.race);
  res.json({
    teams: db.getPitTeams(sessionKey),
    stops: db.getPitStops(sessionKey, text(req.query.team)),
  });
});

app.use((error, req, res, next) => {
  console.error(error.message);
  res.status(500).json({ error: "Napaka na strežniku." });
});

const port = Number(process.env.PORT || 3000);
app
  .listen(port, () => {
    console.log(`Aplikacija je na voljo na http://localhost:${port}`);
    scheduler.startScheduler();
  })
  .on("error", () => {
    console.error(`Vrata ${port} so zasedena.`);
    process.exitCode = 1;
  });
