import test from 'node:test';
import assert from 'node:assert/strict';
import { OrderBook } from '../src/book.js';
import { createServer } from '../src/server.js';

const o = (trader, side, price, qty) => ({ trader, side, price, qty });

test('non-crossing orders rest on the book sorted by price', () => {
  const b = new OrderBook();
  b.place(o('a', 'buy', 99, 1));
  b.place(o('b', 'buy', 100, 1));
  b.place(o('c', 'sell', 105, 1));
  b.place(o('d', 'sell', 103, 1));
  assert.deepEqual(b.depth().bids.map((l) => l.price), [100, 99]);
  assert.deepEqual(b.depth().asks.map((l) => l.price), [103, 105]);
  assert.equal(b.spread(), 3);
});

test('crossing order trades at the resting price', () => {
  const b = new OrderBook();
  b.place(o('m', 'sell', 100, 5));
  const { fills, order } = b.place(o('t', 'buy', 102, 3));
  assert.equal(fills.length, 1);
  assert.equal(fills[0].price, 100);
  assert.equal(order.status, 'filled');
  assert.equal(b.depth().asks[0].qty, 2);
});

test('price-time priority: earlier order at same price fills first', () => {
  const b = new OrderBook();
  const first = b.place(o('m1', 'sell', 100, 1)).order;
  const second = b.place(o('m2', 'sell', 100, 1)).order;
  b.place(o('t', 'buy', 100, 1));
  assert.equal(first.status, 'filled');
  assert.equal(second.status, 'open');
});

test('large taker sweeps multiple levels and rests the remainder', () => {
  const b = new OrderBook();
  b.place(o('m1', 'sell', 100, 2));
  b.place(o('m2', 'sell', 101, 2));
  const { fills, order } = b.place(o('t', 'buy', 101, 5));
  assert.deepEqual(fills.map((f) => [f.price, f.qty]), [[100, 2], [101, 2]]);
  assert.equal(order.remaining, 1);
  assert.equal(b.depth().bids[0].qty, 1);
});

test('self-trade prevention cancels the resting order', () => {
  const b = new OrderBook();
  const mine = b.place(o('a', 'sell', 100, 1)).order;
  const { fills } = b.place(o('a', 'buy', 100, 1));
  assert.equal(fills.length, 0);
  assert.equal(mine.status, 'cancelled');
});

test('cancel removes an order and checks ownership', () => {
  const b = new OrderBook();
  const { order } = b.place(o('a', 'buy', 99, 1));
  assert.throws(() => b.cancel(order.id, 'mallory'), /not your/);
  b.cancel(order.id, 'a');
  assert.equal(b.depth().bids.length, 0);
  assert.throws(() => b.cancel(order.id, 'a'), /cancelled/);
});

test('invalid orders are rejected', () => {
  const b = new OrderBook();
  assert.throws(() => b.place(o('a', 'hold', 1, 1)), /side/);
  assert.throws(() => b.place(o('a', 'buy', -1, 1)), /positive/);
});

test('HTTP API places, matches and lists orders', async () => {
  const server = createServer();
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (body) => fetch(`${base}/orders`, { method: 'POST', body: JSON.stringify(body) });
  assert.equal((await post(o('m', 'sell', 2000, 2))).status, 201);
  const r = await post(o('t', 'buy', 2000, 1));
  assert.equal((await r.json()).fills[0].qty, 1);
  const book = await (await fetch(`${base}/book`)).json();
  assert.equal(book.asks[0].qty, 1);
  assert.equal((await post({ side: 'buy' })).status, 400);
  server.close();
});
