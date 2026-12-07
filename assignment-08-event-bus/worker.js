const fs = require("fs");
const path = require("path");
const amqp = require("amqplib");
const dataPath = path.join(__dirname, "../assignment-02-parser/data/standings.json");

async function start() {
  const connection = await amqp.connect("amqp://localhost:5672");
  connection.on("error", (error) => console.error("RabbitMQ:", error.message));
  connection.on("close", () => {
    console.error("Povezava prekinjena. Ponovno zaženite worker.");
    process.exitCode = 1;
  });
  const channel = await connection.createConfirmChannel();
  channel.on("error", (error) =>
    console.error("RabbitMQ kanal:", error.message),
  );
  await channel.assertQueue("f1-events", { durable: true });
  await channel.assertQueue("f1-results", { durable: true });
  // Worker obdeluje po en nepotrjen dogodek naenkrat.
  await channel.prefetch(1);
  await channel.consume("f1-events", async (message) => {
    if (!message) return;
    let event;
    try {
      event = JSON.parse(message.content.toString());
      if (!event || typeof event.requestId !== "string" || !event.requestId) {
        throw new Error("Manjka requestId.");
      }
    } catch (error) {
      console.error("Zavržen neveljaven dogodek:", error.message);
      channel.ack(message);
      return;
    }
    let result;
    try {
      const content = await fs.promises.readFile(dataPath, "utf8");
      const drivers = JSON.parse(content);
      const first = drivers.find((driver) => driver.driver === event.driver1);
      const second = drivers.find((driver) => driver.driver === event.driver2);
      if (!first || !second) throw new Error("Izbrani voznik ne obstaja.");
      if (first.driver === second.driver) {
        throw new Error("Izberite dva različna voznika.");
      }
      result = {
        requestId: event.requestId,
        first,
        second,
        pointsDifference: Math.abs(first.points - second.points),
        positionDifference: Math.abs(first.position - second.position),
        betterDriver:
          first.position < second.position ? first.driver : second.driver,
      };
    } catch (error) {
      result = { requestId: event.requestId, error: error.message };
    }
    try {
      const content = Buffer.from(JSON.stringify(result));
      // Počakamo na potrditev RabbitMQ, preden potrdimo vhodni dogodek.
      await new Promise((resolve, reject) => {
        channel.sendToQueue(
          "f1-results",
          content,
          { persistent: true },
          (error) => {
            if (error) reject(error);
            else resolve();
          },
        );
      });
      // Dogodek potrdimo šele, ko RabbitMQ sprejme rezultat.
      channel.ack(message);
      console.log("Obdelana zahteva:", event.requestId);
    } catch (error) {
      console.error("Rezultata ni mogoče poslati:", error.message);
      try {
        // Neuspešen dogodek zavrnemo brez samodejnega ponavljanja.
        channel.nack(message, false, false);
      } catch {
        /* Kanal je že zaprt. */
      }
    }
  });
  console.log("Worker posluša vrsto f1-events.");
}

start().catch((error) => {
  console.error("Worker se ni zagnal:", error.message);
  process.exit(1);
});
