# Naloga 8 – Dogodkovno vodilo

## Zagon

Uporabite obstoječi Docker vsebnik `f1-rabbitmq`. Če je ustavljen, v Docker Desktop kliknite Start ali izvedite `docker start f1-rabbitmq`. Ne ustvarjajte novega vsebnika in ne spreminjajte konfiguracije.

V tej mapi namestite odvisnost in zaženite strežnik:

```sh
npm install
npm run server
```

V drugem terminalu v isti mapi:

```sh
npm run worker
```

Odprite http://localhost:3000. RabbitMQ mora biti dosegljiv na `amqp://localhost:5672`.
