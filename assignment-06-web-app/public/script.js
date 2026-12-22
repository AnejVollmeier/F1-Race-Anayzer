const sourceNames = {
  scraping: "Web scraping",
  rest: "REST API",
  grpc: "gRPC",
  llm: "LLM",
};
const $ = (id) => document.getElementById(id);
let lastUpdates = "";
let pitChart;

// ---------- Pomožne funkcije ----------

async function api(url, options) {
  const response = await fetch(url, options);
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Zahteva ni uspela.");
  return data;
}

function formatTime(iso) {
  return new Date(iso).toLocaleString("sl-SI", {
    day: "numeric",
    month: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Slovenska dvojina in množina: 1 mesto, 2 mesti, 3 mesta, 5 mest.
function plural(number, forms) {
  const n = Math.abs(number) % 100;
  const form = n === 1 ? 0 : n === 2 ? 1 : n === 3 || n === 4 ? 2 : 3;
  return `${number} ${forms[form]}`;
}

function seconds(value) {
  return `${value.toFixed(1).replace(".", ",")} s`;
}

// Vrstico tabele sestavimo s textContent, zato zunanji podatki ne morejo vstaviti HTML.
function tableRow(values, numericColumns = []) {
  const row = document.createElement("tr");
  values.forEach((value, index) => {
    const cell = document.createElement("td");
    cell.textContent = value;
    if (numericColumns.includes(index)) cell.className = "num";
    row.append(cell);
  });
  return row;
}

function fillTable(body, rows, columns, numericColumns) {
  body.replaceChildren();
  if (rows.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = columns;
    cell.className = "empty";
    cell.textContent = "Ni podatkov za izbrane pogoje.";
    row.append(cell);
    body.append(row);
    return;
  }
  rows.forEach((values) => body.append(tableRow(values, numericColumns)));
}

function fillSelect(select, items, firstOption) {
  const selected = select.value;
  select.replaceChildren();
  if (firstOption) select.add(new Option(firstOption, ""));
  items.forEach(([value, label]) => select.add(new Option(label, value)));
  // Ob osvežitvi ohranimo izbiro, če vrednost še obstaja.
  if ([...select.options].some((option) => option.value === selected)) {
    select.value = selected;
  }
}

// ---------- Zavihki ----------

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((panel) => (panel.hidden = true));
    tab.classList.add("active");
    $(tab.dataset.tab).hidden = false;
  });
});

// ---------- Stanje virov ----------

async function loadStatus() {
  const status = await api("/api/status");
  const list = $("sources");
  list.replaceChildren();

  for (const [key, name] of Object.entries(sourceNames)) {
    const source = status.sources.find((s) => s.source === key);
    const item = document.createElement("li");
    const label = document.createElement("strong");
    label.textContent = name;
    let detail;
    if (key === "llm" && !status.llmKey) {
      item.className = "error";
      detail = "manjka API ključ";
    } else if (source?.error) {
      item.className = "error";
      detail = source.updated_at
        ? `napaka, podatki z dne ${formatTime(source.updated_at)}`
        : "napaka pri pridobivanju";
      item.title = source.error;
    } else if (source?.updated_at) {
      item.className = "ok";
      detail = formatTime(source.updated_at);
    } else if (key === "llm") {
      detail = "ob zahtevi";
    } else {
      detail = "pridobivanje ...";
    }
    item.append(label, ` ${detail}`);
    list.append(item);
  }

  $("refresh").disabled = status.refreshing;
  $("refresh").textContent = status.refreshing ? "Osvežujem ..." : "Osveži podatke";

  // Ko se kateri od virov osveži, ponovno naložimo podatke na strani.
  const updates = status.sources.map((s) => s.source + s.updated_at).join();
  if (updates !== lastUpdates) {
    lastUpdates = updates;
    await loadAll();
  }
  setTimeout(loadStatus, status.refreshing ? 3000 : 60000);
}

$("refresh").addEventListener("click", async () => {
  $("refresh").disabled = true;
  $("refresh").textContent = "Osvežujem ...";
  try {
    await api("/api/refresh", { method: "POST" });
  } finally {
    lastUpdates = "";
    await loadStatus();
  }
});

// ---------- Lestvica in zgodovina iskanja ----------

async function loadDriverFilters() {
  const { teams, nationalities } = await api("/api/drivers/filters");
  fillSelect($("team"), teams.map((t) => [t, t]), "Vse ekipe");
  fillSelect($("nationality"), nationalities.map((n) => [n, n]), "Vse narodnosti");
}

async function searchDrivers(save = false) {
  const params = new URLSearchParams({
    search: $("search").value.trim(),
    team: $("team").value,
    nationality: $("nationality").value,
  });
  if (save) params.set("save", "1");
  const drivers = await api(`/api/drivers?${params}`);
  fillTable(
    $("standings-body"),
    drivers.map((d) => [d.position, d.driver, d.nationality, d.team, d.points]),
    5,
    [0, 4],
  );
  $("standings-info").textContent = `Prikazanih voznikov: ${drivers.length}`;
  if (save) loadHistory();
}

async function loadHistory() {
  const history = await api("/api/history");
  const list = $("history");
  list.replaceChildren();
  $("clear-history").hidden = history.length === 0;

  if (history.length === 0) {
    const item = document.createElement("li");
    item.className = "muted";
    item.textContent = "Ni shranjenih iskanj.";
    list.append(item);
    return;
  }

  for (const entry of history) {
    const item = document.createElement("li");
    const repeat = document.createElement("button");
    repeat.type = "button";
    repeat.className = "repeat";
    repeat.title = "Ponovi iskanje";
    repeat.textContent =
      [entry.query && `"${entry.query}"`, entry.team, entry.nationality]
        .filter(Boolean)
        .join(" · ");
    const time = document.createElement("small");
    time.textContent = formatTime(entry.searched_at);
    repeat.append(time);
    repeat.addEventListener("click", () => {
      $("search").value = entry.query;
      $("team").value = entry.team;
      $("nationality").value = entry.nationality;
      searchDrivers(true);
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "delete";
    remove.title = "Izbriši vnos";
    remove.textContent = "×";
    remove.addEventListener("click", async () => {
      await api(`/api/history/${entry.id}`, { method: "DELETE" });
      loadHistory();
    });

    item.append(repeat, remove);
    list.append(item);
  }
}

$("search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  searchDrivers(true);
});

$("clear-history").addEventListener("click", () => {
  $("confirm-dialog").showModal();
});

$("confirm-cancel").addEventListener("click", () => {
  $("confirm-dialog").close();
});

$("confirm-dialog").addEventListener("click", (event) => {
  if (event.target === $("confirm-dialog")) $("confirm-dialog").close();
});

$("confirm-ok").addEventListener("click", async () => {
  $("confirm-ok").disabled = true;
  try {
    await api("/api/history", { method: "DELETE" });
    $("confirm-dialog").close();
    loadHistory();
  } finally {
    $("confirm-ok").disabled = false;
  }
});

// ---------- Dirke in rezultati ----------

async function loadRaceFilters() {
  const { races, drivers } = await api("/api/races");
  fillSelect($("race"), races.map((r) => [r.id, `${r.name} (${r.date})`]), "Vse dirke");
  fillSelect($("race-driver"), drivers.map((d) => [d.id, d.name]), "Vsi vozniki");
}

async function loadResults() {
  const params = new URLSearchParams({
    race: $("race").value,
    driver: $("race-driver").value,
    status: $("status").value,
  });
  const results = await api(`/api/results?${params}`);
  fillTable(
    $("results-body"),
    results.map((r) => [
      r.date,
      r.race,
      r.position,
      r.driver,
      r.team,
      r.points,
      r.fastest_lap || "–",
      r.status,
    ]),
    8,
    [2, 5],
  );
}

["race", "race-driver", "status"].forEach((id) =>
  $(id).addEventListener("change", loadResults),
);

// ---------- Primerjava ----------

async function loadCompareDrivers() {
  const drivers = await api("/api/drivers");
  const items = drivers.map((d) => [d.driver, `${d.position}. ${d.driver}`]);
  fillSelect($("first-driver"), items);
  fillSelect($("second-driver"), items);
  if (!$("second-driver").dataset.touched && items.length > 1) {
    $("second-driver").selectedIndex = 1;
  }
}

$("second-driver").addEventListener("change", (event) => {
  event.target.dataset.touched = "1";
});

function addParagraph(parent, label, text) {
  const p = document.createElement("p");
  const strong = document.createElement("strong");
  strong.textContent = `${label}: `;
  p.append(strong, text);
  parent.append(p);
}

$("compare-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  $("compare-info").textContent = "Pripravljam primerjavo, analiza LLM lahko traja do minute ...";

  try {
    const data = await api("/api/compare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstDriver: $("first-driver").value,
        secondDriver: $("second-driver").value,
        analysisType: $("analysis-type").value,
      }),
    });
    const { first, second } = data;
    $("first-name").textContent = first.driver;
    $("second-name").textContent = second.driver;
    fillTable(
      $("compare-body"),
      [
        ["Ekipa", first.team, second.team, first.team === second.team ? "ista ekipa" : "–"],
        ["Narodnost", first.nationality, second.nationality, "–"],
        ["Mesto", first.position, second.position,
          plural(Math.abs(first.position - second.position), ["mesto", "mesti", "mesta", "mest"])],
        ["Točke", first.points, second.points,
          plural(Math.abs(first.points - second.points), ["točka", "točki", "točke", "točk"])],
      ],
      4,
    );

    const analysis = $("analysis");
    analysis.replaceChildren();
    if (data.analysis) {
      const title = document.createElement("h3");
      title.textContent = data.analysis.title;
      analysis.append(title);
      addParagraph(analysis, "Povzetek", data.analysis.summary);
      addParagraph(analysis, "Uspešnejši voznik", data.analysis.betterDriver);
      addParagraph(analysis, "Utemeljitev", data.analysis.reason);
      const note = document.createElement("p");
      note.className = "muted";
      note.textContent = `Analiza LLM, pripravljena ${formatTime(data.analysis.createdAt)}.`;
      analysis.append(note);
    } else {
      addParagraph(analysis, "Analiza LLM ni uspela", data.analysisError);
    }
    $("compare-output").hidden = false;
    $("compare-info").textContent = "";
  } catch (error) {
    $("compare-info").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

// ---------- Postanki v boksih ----------

async function loadPitRaces() {
  const races = await api("/api/pitstops/races");
  fillSelect($("pit-race"), races.map((r) => [r.session_key, `${r.name} · ${r.date}`]));
}

async function loadPitStops() {
  if (!$("pit-race").value) return;
  const params = new URLSearchParams({ race: $("pit-race").value, team: $("pit-team").value });
  const { teams, stops } = await api(`/api/pitstops?${params}`);
  fillSelect($("pit-team"), teams.map((t) => [t, t]), "Vse ekipe");

  // Postanki so že urejeni od najhitrejšega do najpočasnejšega.
  $("pit-count").textContent = stops.length;
  if (stops.length) {
    const average = stops.reduce((sum, s) => sum + s.duration, 0) / stops.length;
    $("pit-fastest").textContent = `${stops[0].driver} · ${seconds(stops[0].duration)}`;
    $("pit-average").textContent = seconds(average);
  } else {
    $("pit-fastest").textContent = "–";
    $("pit-average").textContent = "–";
  }

  fillTable(
    $("pit-body"),
    stops.map((s) => [s.lap ?? "–", s.driver, s.team, seconds(s.duration)]),
    4,
    [0, 3],
  );

  // Graf: najhitrejši postanek vsakega voznika.
  const fastest = new Map();
  for (const stop of stops) {
    if (!fastest.has(stop.driver)) fastest.set(stop.driver, stop.duration);
  }
  if (!pitChart) {
    pitChart = new Chart($("pit-chart"), {
      type: "bar",
      data: { labels: [], datasets: [{ data: [], backgroundColor: "#286caa", borderRadius: 3 }] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { display: false },
          title: { display: true, text: "Najhitrejši postanek posameznega voznika" },
          tooltip: { callbacks: { label: (context) => seconds(context.raw) } },
        },
        scales: { y: { title: { display: true, text: "Čas (s)" } } },
      },
    });
  }
  pitChart.data.labels = [...fastest.keys()];
  pitChart.data.datasets[0].data = [...fastest.values()];
  pitChart.update();
}

$("pit-race").addEventListener("change", () => {
  $("pit-team").value = "";
  loadPitStops();
});
$("pit-team").addEventListener("change", loadPitStops);

// ---------- Zagon ----------

async function loadAll() {
  await Promise.all([
    loadDriverFilters().then(() => searchDrivers()),
    loadHistory(),
    loadRaceFilters().then(loadResults),
    loadCompareDrivers(),
    loadPitRaces().then(loadPitStops),
  ]).catch((error) => console.error(error));
}

loadStatus();
