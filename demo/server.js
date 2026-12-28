/** Runs the page, the function and a pretend franchise system on this computer. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { main } = require('../src/app/functions/search-territory');

const LIST_ID = '42';
const PLACES = [
  { zip: '30301', city: 'Atlanta', miles: 0 }, { zip: '30305', city: 'Buckhead', miles: 6 },
  { zip: '30030', city: 'Decatur', miles: 7 }, { zip: '30080', city: 'Smyrna', miles: 11 },
  { zip: '30060', city: 'Marietta', miles: 17 },
];
const TAKEN = {
  'Bright Paws': ['30301', '30305'], 'Corner Bakehouse': [], 'Tidy Trades': PLACES.map((p) => p.zip),
};

/** Made-up territories, including private fields that must never reach the browser. */
function territories(zip, brand) {
  if (zip !== '30301') return null;
  return Object.entries(TAKEN).filter(([name]) => !brand || name === brand).map(([name, taken]) => ({
    brand: name,
    status: taken.includes(zip) ? 'sold' : 'open',
    owner: 'PRIVATE Example Owner',
    fee: 'PRIVATE 45000',
    nearby: PLACES.slice(1).map((p) => ({
      ...p, status: taken.includes(p.zip) ? 'sold' : 'open', owner: 'PRIVATE Example Owner',
    })),
  }));
}

const listen = (handler, port) => new Promise((resolve) => {
  const server = http.createServer(handler).listen(port, '127.0.0.1', () => resolve(server));
});
const json = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
};

async function start(port = 3000) {
  const api = await listen((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.headers.authorization !== 'Bearer demo-key') return json(res, 401, {});
    const found = territories(url.searchParams.get('zip'), url.searchParams.get('brand'));
    return found ? json(res, 200, { territories: found }) : json(res, 404, {});
  }, 0);
  process.env.TERRITORY_API_URL = `http://127.0.0.1:${api.address().port}`;
  process.env.TERRITORY_API_KEY = 'demo-key';
  process.env.CONSULTANT_LIST_ID = LIST_ID;

  const page = fs.readFileSync(path.join(__dirname, '../page/territory-search.html'), 'utf8');
  const site = await listen(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/hs/serverless/search-territory') {
      const params = {};
      for (const [key, value] of url.searchParams) (params[key] ??= []).push(value);
      // HubSpot supplies this for a logged-in member. Open /?guest to see a refusal.
      const guest = req.headers.referer?.includes('guest');
      const contact = guest ? undefined : { isLoggedIn: true, listMemberships: [LIST_ID] };
      const result = await main({ params, contact });
      return json(res, result.statusCode, result.body, result.headers);
    }
    if (url.pathname !== '/') return json(res, 404, {});
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': 'same-origin' });
    return res.end(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width">
<title>Territory search demo</title><body style="margin:2rem">${page}</body></html>`);
  }, port);
  return { api, site, close: () => { api.close(); site.close(); } };
}

if (require.main === module) {
  start().then(() => console.log('Open http://localhost:3000 and search 30301. Stop with Ctrl+C.'));
}
module.exports = { start };
