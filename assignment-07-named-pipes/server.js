const net = require('net');
const fs = require('fs');
const path = require('path');

const PIPE_PATH = '\\\\.\\pipe\\f1-race-analyzer';
const DATA_PATH = path.join(__dirname, '../assignment-02-parser/data/standings.json');
const TEAM_STATS_NOTE = 'Statistika voznikov iz uporabljene lestvice F1 2024. Uradno konstruktorsko prvenstvo ima ločeno lestvico.';

function normalizeName(name) {
  return typeof name === 'string' ? name.trim().toLowerCase() : '';
}

function findDriver(drivers, name) {
  const search = normalizeName(name);
  return drivers.find(driver => normalizeName(driver.driver) === search);
}

function success(data) {
  return { success: true, data };
}

function failure(error) {
  return { success: false, error };
}

function handleRequest(request, drivers) {
  switch (request?.action) {
    case 'GetDrivers':
      return success(drivers);

    case 'GetDriver': {
      const driver = findDriver(drivers, request.driver);
      return driver ? success(driver) : failure('Voznik ne obstaja.');
    }

    case 'CompareDrivers': {
      const firstDriver = findDriver(drivers, request.firstDriver);
      const secondDriver = findDriver(drivers, request.secondDriver);

      if (!firstDriver || !secondDriver) return failure('Eden od voznikov ne obstaja.');
      if (firstDriver === secondDriver) return failure('Izberi dva različna voznika.');

      // Manjša številka mesta pomeni boljšo uvrstitev.
      const betterDriver = firstDriver.position < secondDriver.position ? firstDriver : secondDriver;

      return success({
        firstDriver,
        secondDriver,
        pointsDifference: Math.abs(firstDriver.points - secondDriver.points),
        positionDifference: Math.abs(firstDriver.position - secondDriver.position),
        betterDriver: betterDriver.driver,
      });
    }

    case 'GetTeamStats': {
      const team = normalizeName(request.team);
      const teamDrivers = drivers.filter(driver => normalizeName(driver.team) === team);
      if (teamDrivers.length === 0) return failure('Ekipa ne obstaja. Vnesi polno ime ekipe z lestvice.');

      let totalPoints = 0;
      let bestDriver = teamDrivers[0];
      for (const driver of teamDrivers) {
        totalPoints += driver.points;
        if (driver.position < bestDriver.position) bestDriver = driver;
      }

      return success({
        team: bestDriver.team,
        driverCount: teamDrivers.length,
        totalPoints,
        averagePoints: totalPoints / teamDrivers.length,
        bestDriver,
        note: TEAM_STATS_NOTE,
      });
    }

    default:
      return failure('Neznana ali manjkajoča vrednost polja action.');
  }
}

function startServer() {
  let drivers;
  try {
    // Preberemo obstoječo lestvico in izberemo polja za odgovore.
    const standings = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    drivers = standings.map(({ driver, team, position, points }) => ({ driver, team, position, points }));
  } catch (error) {
    console.error('Branje lestvice ni uspelo: ' + error.message);
    process.exitCode = 1;
    return;
  }

  const server = net.createServer(socket => {
    socket.setEncoding('utf8');
    socket.on('error', error => console.error('Napaka povezave: ' + error.message));

    // Vsaka povezava sestavlja svoje vrstice iz prispelih delov.
    let buffer = '';
    socket.on('data', chunk => {
      buffer += chunk;
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        let request;
        try {
          request = JSON.parse(line);
        } catch {
          socket.write(JSON.stringify(failure('Zahteva ni veljaven JSON.')) + '\n');
          continue;
        }

        socket.write(JSON.stringify(handleRequest(request, drivers)) + '\n');
      }
    });
  });

  server.on('error', error => {
    console.error('Zagon strežnika ni uspel: ' + error.message);
    process.exitCode = 1;
  });

  server.listen(PIPE_PATH, () => console.log('Strežnik posluša na ' + PIPE_PATH));
}

if (process.platform === 'win32') {
  startServer();
} else {
  console.error('Za zagon uporabi Windows.');
  process.exitCode = 1;
}
