const grpc = require("@grpc/grpc-js");
const protoLoader = require("@grpc/proto-loader");
const fs = require("fs");
const path = require("path");
const { XMLParser, XMLValidator } = require("fast-xml-parser");

// Storitev ponuja podatke o dirkah in rezultatih iz XML datotek naloge 1.
const dataFolder = path.join(__dirname, "../../assignment-01-xml-json/data");
const definition = protoLoader.loadSync(path.join(__dirname, "races.proto"));
const races = grpc.loadPackageDefinition(definition).races;
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
  parseTagValue: false,
});

// Datoteke beremo ob vsaki zahtevi, zato odjemalec vedno dobi trenutno stanje.
function readRecords(fileName, rootName, recordName) {
  const xml = fs.readFileSync(path.join(dataFolder, fileName), "utf8");
  if (XMLValidator.validate(xml) !== true) {
    throw new Error(`Neveljaven XML v ${fileName}.`);
  }
  const records = parser.parse(xml)[rootName]?.[recordName];
  if (!records) throw new Error(`V ${fileName} ni zapisov.`);
  return Array.isArray(records) ? records : [records];
}

function getRaces(call, callback) {
  try {
    const list = readRecords("races.xml", "races", "race").map((race) => ({
      id: race.id,
      name: race.name,
      circuit: race.circuit,
      country: race.country,
      date: race.date,
      laps: Number(race.laps),
      circuitLengthKm: Number(race.circuitLengthKm),
    }));
    callback(null, { races: list });
  } catch (error) {
    callback({ code: grpc.status.INTERNAL, details: error.message });
  }
}

function getDrivers(call, callback) {
  try {
    const list = readRecords("drivers.xml", "drivers", "driver").map(
      (driver) => ({
        id: driver.id,
        firstName: driver.firstName,
        lastName: driver.lastName,
        carNumber: Number(driver.carNumber),
        country: driver.country,
        team: driver.team,
        birthDate: driver.birthDate,
      }),
    );
    callback(null, { drivers: list });
  } catch (error) {
    callback({ code: grpc.status.INTERNAL, details: error.message });
  }
}

function getResults(call, callback) {
  try {
    const list = readRecords("results.xml", "results", "result").map(
      (result) => ({
        id: result.id,
        driverId: result.driverId,
        raceId: result.raceId,
        position: Number(result.position),
        points: Number(result.points),
        fastestLap: result.fastestLap || "",
        status: result.status,
      }),
    );
    callback(null, { results: list });
  } catch (error) {
    callback({ code: grpc.status.INTERNAL, details: error.message });
  }
}

const server = new grpc.Server();
server.addService(races.RaceService.service, {
  getRaces,
  getDrivers,
  getResults,
});
server.bindAsync(
  "localhost:50052",
  grpc.ServerCredentials.createInsecure(),
  (error) => {
    if (error) {
      console.error("Zagon gRPC storitve ni uspel:", error.message);
      process.exitCode = 1;
      return;
    }
    console.log("gRPC storitev posluša na localhost:50052.");
  },
);
