const puppeteer = require("puppeteer");

// Web scraping: lestvica voznikov s strani Formule 1 (po zgledu naloge 2).
const sourceUrl = "https://www.formula1.com/en/results/2024/drivers";

async function scrapeStandings() {
  let browser;
  try {
    browser = await puppeteer.launch({ headless: true });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    const response = await page.goto(sourceUrl, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    if (!response || !response.ok()) {
      throw new Error(`Stran ni dostopna (HTTP ${response?.status() ?? "neznan"}).`);
    }
    await page.waitForSelector("table tbody tr td", { timeout: 30000 });

    const standings = await page.evaluate(() => {
      const expectedHeaders = ["Pos.", "Driver", "Nationality", "Team", "Pts."];
      // Tabelo prepoznamo po naslovih stolpcev, ne po spremenljivih CSS razredih.
      const table = Array.from(document.querySelectorAll("table")).find((t) => {
        const headers = Array.from(t.querySelectorAll("thead th"), (cell) =>
          cell.textContent.trim(),
        );
        return headers.join("|") === expectedHeaders.join("|");
      });
      if (!table) throw new Error("Tabela voznikov ni bila najdena.");

      return Array.from(table.querySelectorAll("tbody tr"), (row) => {
        const cells = row.querySelectorAll("td");
        // Prva dva elementa vsebujeta ime in priimek, tretji pa kratico.
        const nameParts = cells[1].querySelectorAll("a > span > span");
        return {
          position: Number(cells[0].textContent.trim()),
          driver: `${nameParts[0]?.textContent} ${nameParts[1]?.textContent}`
            .replace(/\s+/g, " ")
            .trim(),
          nationality: cells[2].textContent.trim(),
          team: cells[3].textContent.trim(),
          points: Number(cells[4].textContent.trim()),
        };
      });
    });

    const valid =
      standings.length > 0 &&
      standings.every(
        (d) =>
          Number.isInteger(d.position) &&
          d.position > 0 &&
          d.driver &&
          !d.driver.includes("undefined") &&
          d.nationality &&
          d.team &&
          Number.isFinite(d.points),
      );
    if (!valid) throw new Error("Pridobljeni podatki lestvice niso veljavni.");
    return standings;
  } finally {
    if (browser) await browser.close();
  }
}

module.exports = { scrapeStandings };
