const grpc = require("@grpc/grpc-js");
const protoLoader = require("@grpc/proto-loader");
const readline = require("readline");
const path = require("path");

// Povezava z gRPC strežnikom.
const proto = protoLoader.loadSync(path.join(__dirname, "f1.proto"));
const f1 = grpc.loadPackageDefinition(proto).f1;
const client = new f1.F1Service(
  "localhost:50051",
  grpc.credentials.createInsecure(),
);

// Omogočimo vnos podatkov v terminalu.
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

// Pravilni slovenski zapis točk.
function formatPoints(points) {
  const lastTwo = points % 100;
  const last = points % 10;

  if (lastTwo >= 11 && lastTwo <= 14) return `${points} točk`;
  if (last === 1) return `${points} točka`;
  if (last === 2) return `${points} točki`;
  if (last === 3 || last === 4) return `${points} točke`;

  return `${points} točk`;
}

// Izpis podatkov o vozniku.
function printDriver(driver) {
  console.log(
    `${driver.position}. ${driver.driver} | ${driver.team} | ${formatPoints(driver.points || 0)}`,
  );
}

// Izpis napake.
function printError(error) {
  console.log("Napaka: " + (error.details || error.message));
}

// Glavni meni aplikacije.
function showMenu() {
  console.log("\n1. Prikaži vse voznike");
  console.log("2. Poišči voznika");
  console.log("3. Primerjaj dva voznika");
  console.log("4. Streaming voznikov");
  console.log("0. Izhod");

  rl.question("Izberi možnost: ", (choice) => {
    // 1. Pridobimo vse voznike.
    if (choice === "1") {
      client.getDrivers({}, (error, response) => {
        if (error) {
          printError(error);
        } else {
          response.drivers.forEach(printDriver);
        }
        showMenu();
      });

      // 2. Poiščemo izbranega voznika.
    } else if (choice === "2") {
      rl.question("Ime in priimek voznika: ", (name) => {
        client.getDriver({ driver: name }, (error, response) => {
          if (error) {
            printError(error);
          } else {
            printDriver(response);
          }
          showMenu();
        });
      });

      // 3. Primerjamo dva voznika.
    } else if (choice === "3") {
      rl.question("Prvi voznik (ime in priimek): ", (first) => {
        rl.question("Drugi voznik (ime in priimek): ", (second) => {
          client.compareDrivers(
            {
              firstDriver: first,
              secondDriver: second,
            },
            (error, response) => {
              if (error) {
                printError(error);
              } else {
                printDriver(response.firstDriver);
                printDriver(response.secondDriver);
                console.log("Razlika v točkah: " + response.pointsDifference);
                console.log("Bolje uvrščen: " + response.betterDriver);
              }
              showMenu();
            },
          );
        });
      });

      // 4. Strežnik postopoma pošilja voznike.
    } else if (choice === "4") {
      console.log("Prejemanje voznikov vsakih približno 500 ms:");

      const stream = client.streamDrivers({});

      stream.on("data", (driver) => {
        const time = new Date().toLocaleTimeString("sl-SI");
        process.stdout.write(`[${time}] `);
        printDriver(driver);
      });

      stream.on("error", (error) => {
        printError(error);
      });

      stream.on("status", (status) => {
        if (status.code === grpc.status.OK) {
          console.log("Streaming končan.");
        }
        showMenu();
      });

      // Če zapremo odjemalca, prekinemo tudi streaming.
      rl.once("close", () => stream.cancel());

      // 0. Zapremo aplikacijo.
    } else if (choice === "0") {
      console.log("Nasvidenje!");
      rl.close();
    } else {
      console.log("Neveljavna možnost.");
      showMenu();
    }
  });
}

// Ob izhodu zapremo gRPC povezavo.
rl.on("close", () => {
  client.close();
});

showMenu();
