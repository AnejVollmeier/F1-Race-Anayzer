// LLM: analiza primerjave dveh voznikov prek OpenRouter (po zgledu naloge 4).
const model = "openrouter/free";

const analysisTypes = {
  points:
    "Primerjava točk in uvrstitev: primerjaj osvojene točke in končni uvrstitvi obeh voznikov. Izračunaj razliko v točkah in številu mest ter pojasni, kateri voznik je bil uspešnejši.",
  teams:
    "Primerjava ekip in dosežkov: navedi, za kateri ekipi sta voznika nastopala v sezoni 2024, nato primerjaj njune individualne dosežke. Ne ocenjuj skupne uspešnosti ekip, ker podatkov o konstruktorskem prvenstvu nimamo.",
  season:
    "Splošna primerjava sezone 2024: pripravi splošno primerjavo obeh voznikov, ki vključuje njuni ekipi, osvojene točke in končni uvrstitvi.",
};

const systemPrompt = `Si pomočnik za primerjavo voznikov Formule 1 za sezono 2024.
Odgovarjaj izključno v knjižni slovenščini. Piši kratko, jasno in slovnično pravilno.
Imena voznikov in ekip ohrani v izvirni obliki.
Odgovarjaj samo na podlagi posredovanih podatkov. Ne izmišljaj si rezultatov dirk, zmag ali drugih statistik.
V betterDriver navedi točno ime bolje uvrščenega voznika; manjša številka pomeni boljšo uvrstitev.
Vrni samo veljaven JSON brez Markdowna, s štirimi nepraznimi besedilnimi polji:
{"title":"Naslov primerjave","summary":"Kratka analiza","betterDriver":"Ime enega od voznikov","reason":"Razlaga na podlagi podatkov"}`;

function buildPrompt(first, second, type) {
  return `Primerjaj voznika ${first.driver} in ${second.driver} za sezono 2024.
Prvi voznik: ${first.driver}; uvrstitev: ${first.position}; točke: ${first.points}; ekipa: ${first.team}; narodnost: ${first.nationality}.
Drugi voznik: ${second.driver}; uvrstitev: ${second.position}; točke: ${second.points}; ekipa: ${second.team}; narodnost: ${second.nationality}.
Vrsta analize: ${analysisTypes[type]}`;
}

async function analyzeDrivers(first, second, type) {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("API ključ manjka. Nastavi OPENROUTER_API_KEY v datoteki .env.");
  }

  let response;
  try {
    response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: buildPrompt(first, second, type) },
        ],
        response_format: { type: "json_object" },
        max_tokens: 6000,
      }),
      signal: AbortSignal.timeout(60000),
    });
  } catch (error) {
    if (error.name === "TimeoutError") {
      throw new Error("OpenRouter ni odgovoril v 60 sekundah. Poskusi pozneje.");
    }
    throw new Error("OpenRouter ni dosegljiv. Preveri internetno povezavo.");
  }

  if (!response.ok) {
    const messages = {
      401: "API ključ ni veljaven.",
      429: "Dosežena je omejitev zahtev. Poskusi pozneje.",
      503: "Brezplačni modeli trenutno niso na voljo. Poskusi pozneje.",
    };
    throw new Error(
      `OpenRouter HTTP ${response.status}: ${messages[response.status] || "Zahteva ni uspela."}`,
    );
  }

  let data;
  try {
    const completion = await response.json();
    // Nekateri modeli JSON vseeno zavijejo v Markdown blok, zato ga odstranimo.
    const content = completion.choices[0].message.content
      .replace(/^```(json)?/i, "")
      .replace(/```$/, "")
      .trim();
    data = JSON.parse(content);
  } catch {
    throw new Error("Model ni vrnil veljavnega odgovora JSON. Poskusi znova.");
  }

  const fields = ["title", "summary", "betterDriver", "reason"];
  if (!fields.every((f) => typeof data?.[f] === "string" && data[f].trim())) {
    throw new Error("Odgovor modela nima vseh zahtevanih polj. Poskusi znova.");
  }
  return {
    title: data.title,
    summary: data.summary,
    betterDriver: data.betterDriver,
    reason: data.reason,
  };
}

module.exports = { analyzeDrivers, analysisTypes };
