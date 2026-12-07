const firstSelect = document.getElementById("driver1");
const secondSelect = document.getElementById("driver2");
const button = document.getElementById("compare");
const status = document.getElementById("status");
const resultBox = document.getElementById("result");
let clientId = null;
let activeRequest = null;
let timeout;
let loaded = false;

function update() {
  // Enake izbire onemogočimo tudi v spustnih seznamih.
  for (const option of firstSelect.options)
    option.disabled = option.value === secondSelect.value;
  for (const option of secondSelect.options)
    option.disabled = option.value === firstSelect.value;
  button.disabled =
    !loaded ||
    !clientId ||
    !!activeRequest ||
    firstSelect.value === secondSelect.value;
}

function fail(message) {
  clearTimeout(timeout);
  activeRequest = null;
  status.textContent = message;
  update();
}

// Vsa besedila vstavljamo s textContent, brez razčlenjevanja HTML.
function textElement(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function showResult(result) {
  resultBox.replaceChildren();
  const title = textElement("h2", "Rezultat primerjave");
  const cards = document.createElement("div");
  cards.className = "choices";

  for (const driver of [result.first, result.second]) {
    const card = document.createElement("article");
    const name = textElement("h3", driver.driver);
    const team = textElement("p", driver.team);
    const score = textElement("p", `${driver.points} točk · ${driver.position}. mesto`);
    score.className = "score";
    card.append(name, team, score);
    cards.append(card);
  }

  const difference = textElement("p",
    `Razlika v točkah: ${result.pointsDifference} · Razlika v uvrstitvah: ${result.positionDifference}`
  );
  const winner = textElement("p", `Bolje uvrščen: ${result.betterDriver}`);
  winner.className = "winner";
  resultBox.append(title, cards, difference, winner);
  resultBox.hidden = false;
}

// Povezavo odpremo pred prvo primerjavo; ready določi identifikator zavihka.
const events = new EventSource("/api/events");
events.addEventListener("ready", (event) => {
  clientId = JSON.parse(event.data).clientId;
  if (loaded)
    status.textContent = "Povezava je pripravljena. Izberite voznika.";
  update();
});
events.onerror = () => {
  clientId = null;
  fail(
    "SSE povezava je prekinjena. Čakam na ponovno povezavo; nato primerjavo pošljite znova.",
  );
};
events.addEventListener("result", (event) => {
  const result = JSON.parse(event.data);
  // Pozne rezultate ali odgovore za drugo zahtevo prezremo.
  if (result.requestId !== activeRequest) return;
  clearTimeout(timeout);
  activeRequest = null;
  if (result.error) return fail(result.error);
  showResult(result);
  status.textContent =
    "Rezultat je prispel prek RabbitMQ in SSE. Lahko izvedete novo primerjavo.";
  update();
});

async function loadDrivers() {
  try {
    const response = await fetch("/api/drivers");
    if (!response.ok) throw new Error("Seznama voznikov ni mogoče naložiti.");
    const drivers = await response.json();
    for (const select of [firstSelect, secondSelect]) {
      for (const driver of drivers)
        select.add(new Option(driver.driver, driver.driver));
      select.disabled = false;
    }
    secondSelect.selectedIndex = 1;
    loaded = true;
    if (clientId)
      status.textContent = "Povezava je pripravljena. Izberite voznika.";
    update();
  } catch (error) {
    fail(error.message);
  }
}

firstSelect.onchange = update;
secondSelect.onchange = update;
document.getElementById("compare-form").onsubmit = async (event) => {
  event.preventDefault();
  if (!clientId || activeRequest) return;
  if (firstSelect.value === secondSelect.value)
    return fail("Izberite dva različna voznika.");
  const requestId = crypto.randomUUID();
  activeRequest = requestId;
  resultBox.hidden = true;
  update();
  status.textContent = "Zahteva je poslana v RabbitMQ. Čakam na rezultat ...";
  timeout = setTimeout(
    () =>
      fail(
        "Rezultat ni prispel v 15 sekundah. Preverite, ali je worker zagnan.",
      ),
    15000,
  );
  try {
    const response = await fetch("/api/compare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId,
        requestId,
        driver1: firstSelect.value,
        driver2: secondSelect.value,
      }),
    });
    const data = await response.json();
    if (!response.ok)
      throw new Error(data.error || "Pošiljanje zahteve ni uspelo.");
  } catch (error) {
    if (activeRequest === requestId) fail(error.message);
  }
};

loadDrivers();
