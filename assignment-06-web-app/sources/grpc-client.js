const grpc = require("@grpc/grpc-js");
const protoLoader = require("@grpc/proto-loader");
const path = require("path");

// gRPC odjemalec za storitev z dirkami in rezultati (grpc-service/).
const definition = protoLoader.loadSync(
  path.join(__dirname, "../grpc-service/races.proto"),
);
const races = grpc.loadPackageDefinition(definition).races;
// Storitev teče lokalno, zato morebitnega sistemskega proxyja ne uporabimo.
const client = new races.RaceService(
  "localhost:50052",
  grpc.credentials.createInsecure(),
  { "grpc.enable_http_proxy": 0 },
);

// Pretvori klic s povratno funkcijo v Promise z rokom 5 sekund.
function call(method) {
  return new Promise((resolve, reject) => {
    const deadline = new Date(Date.now() + 5000);
    client[method]({}, { deadline }, (error, response) => {
      if (error) {
        const message =
          error.code === grpc.status.UNAVAILABLE ||
          error.code === grpc.status.DEADLINE_EXCEEDED
            ? "gRPC storitev ni dosegljiva. Zaženi npm run grpc."
            : error.details || error.message;
        reject(new Error(message));
      } else {
        resolve(response);
      }
    });
  });
}

async function fetchRaceData() {
  const [raceList, driverList, resultList] = await Promise.all([
    call("getRaces"),
    call("getDrivers"),
    call("getResults"),
  ]);
  return {
    races: raceList.races,
    drivers: driverList.drivers,
    results: resultList.results,
  };
}

module.exports = { fetchRaceData };
