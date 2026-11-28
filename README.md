# orderbook-otc

A limit order matching engine with a small HTTP API. It is the core of a trading desk: traders post buy and sell orders, the engine pairs them up, and the book shows what is left.

## Matching rules

- Orders match by price first, then by arrival time.
- A trade executes at the resting order's price, so a buyer willing to pay 102 who meets a seller at 100 pays 100.
- A large order sweeps several price levels and any unfilled quantity rests on the book as a new order.
- If a trader's new order would match their own resting order, the resting one is cancelled instead of trading. This prevents wash trades.
- Only the owner of an order can cancel it.

## API

| Method | Path | Body | Result |
|---|---|---|---|
| POST | `/orders` | `{trader, side, price, qty}` | the order and any fills |
| DELETE | `/orders/:id` | `{trader}` | the cancelled order |
| GET | `/book` | | aggregated bids and asks |
| GET | `/trades` | | the last 50 trades |

```
npm start
curl -X POST localhost:3000/orders -d '{"trader":"ana","side":"sell","price":2000,"qty":2}'
curl -X POST localhost:3000/orders -d '{"trader":"ben","side":"buy","price":2000,"qty":1}'
curl localhost:3000/book
```

## Tests

```
npm test
```

Needs Node 20 or later and has no dependencies. State lives in memory, so restarting the server clears the book.

## License

MIT
