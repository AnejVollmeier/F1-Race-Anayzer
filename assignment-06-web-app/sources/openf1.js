// REST API: postanki v boksih za sezono 2024 (OpenF1, brez API ključa).
const baseUrl = "https://api.openf1.org/v1";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// GET zahteva na OpenF1; ob omejitvi zahtev (HTTP 429) počakamo in poskusimo znova.
async function get(endpoint, query) {
  const url = `${baseUrl}/${endpoint}?${query}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (response.ok) return response.json();
    if (response.status !== 429 || attempt === 3) {
      throw new Error(`OpenF1 HTTP ${response.status} (${endpoint})`);
    }
    await wait(5000 * attempt);
  }
}

async function fetchPitStops() {
  // 1. zahteva: seznam vseh dirk sezone 2024.
  const sessions = (await get("sessions", "year=2024&session_name=Race")).filter(
    (s) => !s.is_cancelled,
  );
  if (sessions.length === 0) throw new Error("OpenF1 ni vrnil nobene dirke.");

  // 2. in 3. zahteva: postanki in vozniki za celoten obseg ključev dirk naenkrat.
  const keys = sessions.map((s) => s.session_key);
  const range = `session_key>=${Math.min(...keys)}&session_key<=${Math.max(...keys)}`;
  const pits = await get("pit", range);
  await wait(1000);
  const drivers = await get("drivers", range);

  // Obseg vsebuje tudi treninge in kvalifikacije, zato obdržimo samo dirke.
  const raceKeys = new Set(keys);
  const names = new Map();
  for (const d of drivers) {
    if (raceKeys.has(d.session_key)) {
      names.set(`${d.session_key}-${d.driver_number}`, {
        name: `${d.first_name} ${d.last_name}`,
        team: d.team_name,
      });
    }
  }

  const races = sessions.map((s) => ({
    sessionKey: s.session_key,
    name: `${s.country_name} (${s.circuit_short_name})`,
    date: s.date_start.slice(0, 10),
  }));
  const stops = pits
    .filter((p) => raceKeys.has(p.session_key) && Number.isFinite(p.pit_duration))
    .map((p) => {
      const driver = names.get(`${p.session_key}-${p.driver_number}`);
      return {
        sessionKey: p.session_key,
        driver: driver?.name || `#${p.driver_number}`,
        team: driver?.team || "Neznana ekipa",
        lap: p.lap_number,
        duration: p.pit_duration,
      };
    });
  if (stops.length === 0) throw new Error("OpenF1 ni vrnil nobenega postanka.");
  return { races, stops };
}

module.exports = { fetchPitStops };
