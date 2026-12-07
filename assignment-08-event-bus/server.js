const http = require('http');
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const amqp = require('amqplib');

const dataPath = path.join(__dirname, '../assignment-02-parser/data/standings.json');
const clients = new Map(); // clientId → odprta SSE povezava
const pending = new Map(); // requestId → clientId in časovna omejitev
let channel;

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function sendEvent(res, name, data) {
  res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
}

function validComparison(event) {
  if (!event) return false;

  const validId = typeof event.requestId === 'string'
    && event.requestId.length > 0
    && event.requestId.length <= 100;
  const validDrivers = typeof event.driver1 === 'string'
    && typeof event.driver2 === 'string';

  return validId && validDrivers;
}

function publishComparison(event) {
  const data = {
    requestId: event.requestId,
    driver1: event.driver1,
    driver2: event.driver2
  };
  const content = Buffer.from(JSON.stringify(data));
  const options = { persistent: true, expiration: '15000' };

  // Promise zaključimo šele po potrditvi objave iz RabbitMQ.
  return new Promise((resolve, reject) => {
    channel.sendToQueue('f1-events', content, options, error => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function finish(requestId, result) {
  const request = pending.get(requestId);
  if (!request) return;
  clearTimeout(request.timer);
  pending.delete(requestId);
  const client = clients.get(request.clientId);
  // Rezultat pošljemo samo zavihku, ki je ustvaril zahtevo.
  if (client) sendEvent(client, 'result', result);
}

async function connect() {
  try {
    const connection = await amqp.connect('amqp://localhost:5672');
    connection.on('error', error => console.error('RabbitMQ:', error.message));
    connection.on('close', () => {
      channel = null;
      for (const id of pending.keys()) {
        finish(id, {
          requestId: id,
          error: 'Povezava z RabbitMQ je prekinjena.'
        });
      }
    });
    // Potrditveni kanal omogoča preverjanje uspešne objave sporočil.
    const nextChannel = await connection.createConfirmChannel();
    nextChannel.on('error', error => console.error('RabbitMQ kanal:', error.message));
    nextChannel.on('close', () => { channel = null; });
    await nextChannel.assertQueue('f1-events', { durable: true });
    await nextChannel.assertQueue('f1-results', { durable: true });
    // Worker vrača rezultate v drugo vrsto, strežnik pa jih posreduje prek SSE.
    await nextChannel.consume('f1-results', message => {
      if (!message) return;
      try {
        const result = JSON.parse(message.content.toString());
        if (result && typeof result.requestId === 'string') {
          finish(result.requestId, result);
        }
      } catch (error) {
        console.error('Neveljaven rezultat:', error.message);
      }
      nextChannel.ack(message);
    });
    channel = nextChannel;
    console.log('RabbitMQ povezan.');
  } catch (error) {
    console.error('RabbitMQ ni dosegljiv. Po zagonu RabbitMQ ponovno zaženite strežnik.', error.message);
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    const files = {
      '/': ['index.html', 'text/html'],
      '/script.js': ['script.js', 'text/javascript'],
      '/style.css': ['style.css', 'text/css']
    };
    if (req.method === 'GET' && files[url.pathname]) {
      const [file, type] = files[url.pathname];
      const content = await fs.promises.readFile(path.join(__dirname, file));
      res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
      return res.end(content);
    }
    if (req.method === 'GET' && url.pathname === '/api/drivers') {
      const content = await fs.promises.readFile(dataPath, 'utf8');
      const drivers = JSON.parse(content);
      return json(res, 200, drivers);
    }
    if (req.method === 'GET' && url.pathname === '/api/events') {
      const clientId = randomUUID();
      // Odgovor ostane odprt, da lahko sproti pošiljamo SSE dogodke.
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive'
      });
      clients.set(clientId, res);
      sendEvent(res, 'ready', { clientId });
      // Komentar ohranja povezavo; rezultatov ne preverjamo s pollingom.
      const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 20000);
      res.on('close', () => {
        clearInterval(heartbeat);
        clients.delete(clientId);
        for (const [id, request] of pending) {
          if (request.clientId === clientId) {
            clearTimeout(request.timer);
            pending.delete(id);
          }
        }
      });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/compare') {
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 4096) {
          return json(res, 413, { error: 'Zahteva je prevelika.' });
        }
      }
      let event;
      try {
        event = JSON.parse(body);
      } catch {
        return json(res, 400, { error: 'Neveljavno sporočilo JSON.' });
      }
      if (!validComparison(event)) {
        return json(res, 400, { error: 'Manjkajo podatki primerjave.' });
      }
      if (!clients.has(event.clientId)) {
        return json(res, 400, { error: 'Najprej vzpostavite SSE povezavo.' });
      }
      if (pending.has(event.requestId)) {
        return json(res, 409, { error: 'Zahteva že obstaja.' });
      }
      if (!channel) {
        return json(res, 503, {
          error: 'RabbitMQ ni dosegljiv. Preverite vsebnik in ponovno zaženite strežnik.'
        });
      }
      // Zahtevo shranimo pred pošiljanjem, da ne izgubimo hitrega odgovora.
      const timer = setTimeout(() => {
        finish(event.requestId, {
          requestId: event.requestId,
          error: 'Rezultat ni prispel v 15 sekundah. Preverite, ali je worker zagnan.'
        });
      }, 15000);
      pending.set(event.requestId, { clientId: event.clientId, timer });
      try {
        await publishComparison(event);
        return json(res, 202, { requestId: event.requestId });
      } catch {
        clearTimeout(timer);
        pending.delete(event.requestId);
        return json(res, 503, { error: 'Pošiljanje v RabbitMQ ni uspelo.' });
      }
    }
    json(res, 404, { error: 'Pot ne obstaja.' });
  } catch (error) {
    console.error(error.message);
    if (!res.headersSent) {
      json(res, 500, { error: 'Napaka pri branju podatkov ali obdelavi zahteve.' });
    } else {
      res.end();
    }
  }
});

server.listen(3000, () => console.log('Spletna stran: http://localhost:3000'));
connect();
