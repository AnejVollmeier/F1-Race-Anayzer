const net = require('net');
const readline = require('readline');

const PIPE_PATH = '\\\\.\\pipe\\f1-race-analyzer';
const RETRY_DELAY = 2000;
const RESPONSE_TIMEOUT = 5000;

function formatPoints(points) {
  const value = points.toLocaleString('sl-SI', { maximumFractionDigits: 2 });
  if (!Number.isInteger(points)) return value + ' točke';

  // Zadnji dve števki ločita med primeri, kot so 3, 13 in 63.
  const lastTwo = points % 100;
  if (lastTwo === 1) return value + ' točka';
  if (lastTwo === 2) return value + ' točki';
  if (lastTwo === 3 || lastTwo === 4) return value + ' točke';
  return value + ' točk';
}

function printDriver(driver) {
  console.log(`${driver.position}. ${driver.driver} | ${driver.team} | ${formatPoints(driver.points)}`);
}

function printResponse(action, response) {
  if (!response.success) {
    console.log('Napaka: ' + response.error);
    return;
  }

  const data = response.data;
  switch (action) {
    case 'GetDrivers':
      data.forEach(printDriver);
      break;
    case 'GetDriver':
      printDriver(data);
      break;
    case 'CompareDrivers': {
      printDriver(data.firstDriver);
      printDriver(data.secondDriver);
      console.log('Razlika v točkah: ' + formatPoints(data.pointsDifference));
      const places = data.positionDifference;
      let placeWord = 'mest';
      if (places === 1) placeWord = 'mesto';
      if (places === 2) placeWord = 'mesti';
      if (places === 3 || places === 4) placeWord = 'mesta';
      console.log('Razlika v uvrstitvah: ' + places + ' ' + placeWord);
      console.log('Bolje uvrščen: ' + data.betterDriver);
      break;
    }
    case 'GetTeamStats':
      console.log('Ekipa: ' + data.team);
      console.log('Število voznikov: ' + data.driverCount);
      console.log('Skupaj: ' + formatPoints(data.totalPoints));
      console.log('Povprečje na voznika: ' + formatPoints(data.averagePoints));
      console.log('Najbolje uvrščen voznik:');
      printDriver(data.bestDriver);
      console.log(data.note);
      break;
  }
}

function startClient() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let socket;
  let retryTimer;
  let responseTimer;
  let closed = false;
  let pendingAction;
  let inputStep = 'offline';
  let firstDriver;

  function prompt(message) {
    rl.setPrompt(message);
    rl.prompt();
  }

  function showMenu() {
    inputStep = 'menu';
    console.log('\n==================================');
    console.log('F1 RACE ANALYZER – NAMED PIPES');
    console.log('==================================');
    console.log('1. Prikaži vse voznike');
    console.log('2. Poišči voznika');
    console.log('3. Primerjaj dva voznika');
    console.log('4. Statistika ekip');
    console.log('0. Izhod');
    prompt('Izberi možnost: ');
  }

  function sendRequest(request) {
    // Med čakanjem dovolimo izhod, naslednjo zahtevo pa šele po odgovoru.
    inputStep = 'waiting';
    pendingAction = request.action;
    socket.write(JSON.stringify(request) + '\n');
    responseTimer = setTimeout(() => {
      console.log('Strežnik ni odgovoril pravočasno.');
      socket.destroy();
    }, RESPONSE_TIMEOUT);
  }

  function connect() {
    socket = net.createConnection(PIPE_PATH);
    socket.setEncoding('utf8');
    let connected = false;
    let buffer = '';

    socket.on('connect', () => {
      connected = true;
      console.log('\nPovezava s strežnikom je vzpostavljena.');
      showMenu();
    });

    socket.on('data', chunk => {
      // Tudi odgovor lahko prispe v več delih.
      buffer += chunk;
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (!pendingAction) continue;

        let response;
        try {
          response = JSON.parse(line);
        } catch {
          console.log('Strežnik je poslal neveljaven odgovor.');
          socket.destroy();
          return;
        }

        clearTimeout(responseTimer);
        printResponse(pendingAction, response);
        pendingAction = undefined;
        showMenu();
      }
    });

    // Ponovni poskus razporedimo samo ob zaprtju povezave.
    socket.on('error', () => socket.destroy());
    socket.on('close', () => {
      clearTimeout(responseTimer);
      pendingAction = undefined;
      firstDriver = undefined;
      inputStep = 'offline';

      if (closed) return;
      if (connected) console.log('\nPovezava s strežnikom je bila prekinjena.');
      console.log('Strežnik trenutno ni dosegljiv. Poskušam se ponovno povezati ...');
      prompt('Za izhod vnesi 0: ');
      retryTimer = setTimeout(connect, RETRY_DELAY);
    });
  }

  rl.on('line', line => {
    if (closed) return;
    const value = line.trim();
    if (value === '0') {
      rl.close();
      return;
    }

    switch (inputStep) {
      case 'menu':
        if (value === '1') {
          sendRequest({ action: 'GetDrivers' });
        } else if (value === '2') {
          inputStep = 'driver';
          prompt('Ime in priimek voznika: ');
        } else if (value === '3') {
          inputStep = 'firstDriver';
          prompt('Prvi voznik (ime in priimek): ');
        } else if (value === '4') {
          inputStep = 'team';
          prompt('Polno ime ekipe (npr. McLaren Mercedes): ');
        } else {
          console.log('Neveljavna možnost.');
          showMenu();
        }
        break;
      case 'driver':
        sendRequest({ action: 'GetDriver', driver: value });
        break;
      case 'firstDriver':
        firstDriver = value;
        inputStep = 'secondDriver';
        prompt('Drugi voznik (ime in priimek): ');
        break;
      case 'secondDriver':
        sendRequest({ action: 'CompareDrivers', firstDriver, secondDriver: value });
        break;
      case 'team':
        sendRequest({ action: 'GetTeamStats', team: value });
        break;
      case 'offline':
        prompt('Za izhod vnesi 0: ');
        break;
    }
  });

  rl.on('SIGINT', () => rl.close());
  rl.on('close', () => {
    closed = true;
    clearTimeout(retryTimer);
    clearTimeout(responseTimer);
    socket.destroy();
    if (!process.stdin.isTTY) process.stdin.destroy();
    console.log('Nasvidenje!');
  });

  connect();
}

if (process.platform === 'win32') {
  startClient();
} else {
  console.error('Za zagon uporabi Windows.');
  process.exitCode = 1;
}
