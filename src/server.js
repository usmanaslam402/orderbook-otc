import http from 'node:http';
import { OrderBook } from './book.js';

export function createServer(book = new OrderBook('ETH/USDC')) {
  const json = (res, code, body) => {
    res.writeHead(code, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const readBody = (req) => new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e5) reject(new Error('body too large')); });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new Error('invalid JSON')); } });
  });

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      if (req.method === 'GET' && url.pathname === '/book') return json(res, 200, book.depth());
      if (req.method === 'GET' && url.pathname === '/trades') return json(res, 200, book.trades.slice(-50));
      if (req.method === 'POST' && url.pathname === '/orders') {
        const { order, fills } = book.place(await readBody(req));
        return json(res, 201, { order, fills });
      }
      const m = url.pathname.match(/^\/orders\/(\d+)$/);
      if (m && req.method === 'DELETE') {
        const { trader } = await readBody(req);
        return json(res, 200, book.cancel(Number(m[1]), trader));
      }
      json(res, 404, { error: 'not found' });
    } catch (e) {
      json(res, 400, { error: e.message });
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = process.env.PORT || 3000;
  createServer().listen(port, () => console.log(`order book listening on :${port}`));
}
