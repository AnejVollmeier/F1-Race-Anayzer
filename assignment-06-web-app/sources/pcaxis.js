// PC-Axis: povprečne mesečne temperature po postajah (SURS, tabela 0156101S).
const sourceUrl =
  "https://pxweb.stat.si/SiStatData/Resources/PX/Databases/Data/0156101S.PX";

// Razčlenjevalnik je povzet po nalogi 3.
function readEntry(text, key) {
  const marker = "\n" + key + "=";
  const start = ("\n" + text).indexOf(marker);
  if (start === -1) throw new Error(`Manjka zapis ${key}.`);
  const content = ("\n" + text).slice(start + marker.length);
  return content.slice(0, content.indexOf(";")).trim();
}

function readLabels(text, key) {
  // Zapis lahko obsega več vrstic; oznake so med narekovaji.
  return readEntry(text, key)
    .match(/"[^"]*"/g)
    .map((label) => label.slice(1, -1));
}

function parsePx(text) {
  const names = readLabels(text, "STUB").concat(readLabels(text, "HEADING"));
  const dimensions = names.map((name) => readLabels(text, `VALUES("${name}")`));
  const values = readEntry(text, "DATA")
    .split(/\s+/)
    .map((value) => {
      if (value.startsWith('"')) return null; // "..." pomeni manjkajoč podatek
      const number = Number(value);
      if (!Number.isFinite(number)) throw new Error(`Neveljavna vrednost: ${value}`);
      return number;
    });

  const [stations, periods, measures] = dimensions;
  if (values.length !== stations.length * periods.length * measures.length) {
    throw new Error("Število vrednosti se ne ujema z dimenzijami.");
  }

  // Vrstni red je postaja, obdobje, meritev; prva meritev je letno povprečje.
  const rows = [];
  stations.forEach((station, s) => {
    periods.forEach((period, p) => {
      const start = (s * periods.length + p) * measures.length;
      for (let month = 1; month < measures.length; month++) {
        rows.push({ station, period, month, temperature: values[start + month] });
      }
    });
  });
  return rows;
}

async function fetchWeather() {
  const response = await fetch(sourceUrl, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`SURS HTTP ${response.status}`);
  // Datoteka je v kodni tabeli windows-1250.
  const text = new TextDecoder("windows-1250").decode(await response.arrayBuffer());
  return parsePx(text);
}

module.exports = { fetchWeather };
