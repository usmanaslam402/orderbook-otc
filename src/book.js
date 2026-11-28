// Limit order book with price-time priority, partial fills and cancellation.

export class OrderBook {
  constructor(pair = 'BASE/QUOTE') {
    this.pair = pair;
    this.bids = []; // sorted: highest price first, then oldest
    this.asks = []; // sorted: lowest price first, then oldest
    this.orders = new Map();
    this.trades = [];
    this.seq = 0;
  }

  // Place a limit order. Returns the order and any trades it produced.
  place({ trader, side, price, qty }) {
    if (side !== 'buy' && side !== 'sell') throw new Error('side must be buy or sell');
    if (!(price > 0) || !(qty > 0)) throw new Error('price and qty must be positive');
    const order = { id: ++this.seq, trader, side, price, qty, remaining: qty, status: 'open' };
    this.orders.set(order.id, order);
    const fills = this.#match(order);
    if (order.remaining > 0) {
      this.#rest(order);
    } else {
      order.status = 'filled';
    }
    return { order, fills };
  }

  #match(taker) {
    const book = taker.side === 'buy' ? this.asks : this.bids;
    const fills = [];
    while (taker.remaining > 0 && book.length > 0) {
      const maker = book[0];
      const crosses = taker.side === 'buy' ? maker.price <= taker.price : maker.price >= taker.price;
      if (!crosses) break;
      if (maker.trader === taker.trader) { // self-trade prevention: cancel the resting order
        maker.status = 'cancelled';
        book.shift();
        continue;
      }
      const qty = Math.min(taker.remaining, maker.remaining);
      taker.remaining -= qty;
      maker.remaining -= qty;
      const trade = {
        id: this.trades.length + 1, price: maker.price, qty,
        buyer: taker.side === 'buy' ? taker.trader : maker.trader,
        seller: taker.side === 'sell' ? taker.trader : maker.trader,
        makerOrder: maker.id, takerOrder: taker.id,
      };
      this.trades.push(trade);
      fills.push(trade);
      if (maker.remaining === 0) { maker.status = 'filled'; book.shift(); }
      else maker.status = 'partial';
    }
    if (taker.remaining > 0 && taker.remaining < taker.qty) taker.status = 'partial';
    return fills;
  }

  #rest(order) {
    const book = order.side === 'buy' ? this.bids : this.asks;
    const better = (a, b) => (order.side === 'buy' ? a.price > b.price : a.price < b.price);
    let i = 0;
    while (i < book.length && !better(order, book[i])) i++;
    book.splice(i, 0, order);
  }

  cancel(id, trader) {
    const o = this.orders.get(id);
    if (!o) throw new Error('unknown order');
    if (o.trader !== trader) throw new Error('not your order');
    if (o.status === 'filled' || o.status === 'cancelled') throw new Error(`order is ${o.status}`);
    const book = o.side === 'buy' ? this.bids : this.asks;
    book.splice(book.indexOf(o), 1);
    o.status = 'cancelled';
    return o;
  }

  depth(levels = 10) {
    const agg = (book) => {
      const out = [];
      for (const o of book) {
        const last = out[out.length - 1];
        if (last && last.price === o.price) last.qty += o.remaining;
        else out.push({ price: o.price, qty: o.remaining });
      }
      return out.slice(0, levels);
    };
    return { pair: this.pair, bids: agg(this.bids), asks: agg(this.asks) };
  }

  spread() {
    if (!this.bids.length || !this.asks.length) return null;
    return this.asks[0].price - this.bids[0].price;
  }
}
