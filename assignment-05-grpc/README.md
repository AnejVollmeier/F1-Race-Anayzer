# Naloga 5 – gRPC

## Tehnologije in pogodba

| Metoda           | Delovanje                                                                                                       |
| ---------------- | --------------------------------------------------------------------------------------------------------------- |
| `GetDrivers`     | Preprost RPC, ki vrne seznam vseh voznikov.                                                                     |
| `GetDriver`      | Preprost RPC, ki po polnem imenu vrne enega voznika.                                                            |
| `CompareDrivers` | Preprost RPC, ki vrne oba voznika z mestoma in točkami, absolutno razliko točk in ime bolje uvrščenega voznika. |
| `StreamDrivers`  | Server-side streaming RPC, ki vrača posamezne voznike približno vsakih 500 ms.                                  |

## Namestitev in zagon

Potrebuješ nameščen Node.js in npm. Iz korena projekta odpri prvi terminal:

```sh
cd assignment-05-grpc
npm install
npm run server
```

V drugem terminalu iz korena projekta zaženi odjemalca:

```sh
cd assignment-05-grpc
npm run client
```
