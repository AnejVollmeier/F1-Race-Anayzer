const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const fs = require('fs');
const path = require('path');

// Pogodbo naložimo dinamično, podatke pa preberemo iz druge naloge.
const definition = protoLoader.loadSync(path.join(__dirname, 'f1.proto'));
const f1 = grpc.loadPackageDefinition(definition).f1;
const drivers = JSON.parse(fs.readFileSync(
  path.join(__dirname, '../assignment-02-parser/data/standings.json'), 'utf8'
));

function findDriver(name) {
  return drivers.find(driver => driver.driver.toLowerCase() === name.trim().toLowerCase());
}

function getDrivers(call, callback) {
  callback(null, { drivers });
}

function getDriver(call, callback) {
  const driver = findDriver(call.request.driver || '');
  if (!driver) {
    callback({ code: grpc.status.NOT_FOUND, details: 'Voznik ne obstaja.' });
    return;
  }
  callback(null, driver);
}

function compareDrivers(call, callback) {
  const firstDriver = findDriver(call.request.firstDriver || '');
  const secondDriver = findDriver(call.request.secondDriver || '');

  if (!firstDriver || !secondDriver) {
    callback({ code: grpc.status.NOT_FOUND, details: 'Eden od voznikov ne obstaja.' });
    return;
  }
  if (firstDriver === secondDriver) {
    callback({ code: grpc.status.INVALID_ARGUMENT, details: 'Izberi dva različna voznika.' });
    return;
  }

  // Boljšo uvrstitev predstavlja manjša številka mesta.
  const betterDriver = firstDriver.position < secondDriver.position ? firstDriver : secondDriver;
  callback(null, {
    firstDriver,
    secondDriver,
    pointsDifference: Math.abs(firstDriver.points - secondDriver.points),
    betterDriver: betterDriver.driver
  });
}

function streamDrivers(call) {
  let index = 0;
  // Vsakih 500 ms pošljemo enega voznika in na koncu zaključimo tok.
  const timer = setInterval(() => {
    if (index < drivers.length) {
      call.write(drivers[index]);
      index++;
    }
    if (index === drivers.length) {
      clearInterval(timer);
      call.end();
    }
  }, 500);

  call.on('cancelled', () => clearInterval(timer));
}

const server = new grpc.Server();
server.addService(f1.F1Service.service, { getDrivers, getDriver, compareDrivers, streamDrivers });
server.bindAsync('localhost:50051', grpc.ServerCredentials.createInsecure(), error => {
  if (error) {
    console.error('Zagon strežnika ni uspel:', error.message);
    process.exitCode = 1;
    return;
  }
  console.log('gRPC strežnik posluša na localhost:50051.');
});
