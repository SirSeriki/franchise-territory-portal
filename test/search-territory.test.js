const test = require('node:test');
const assert = require('node:assert/strict');
const { main } = require('../src/app/functions/search-territory');
const { start } = require('../demo/server');

const member = { isLoggedIn: true, listMemberships: [42] };
const search = (zip, contact = member, brand = '') => main({ params: { zip: [zip], brand: [brand] }, contact });
let servers;
test.before(async () => { servers = await start(0); });
test.after(() => servers.close());

test('only approved, logged-in consultants get an answer', async () => {
  assert.equal((await main({ params: { zip: ['30301'] } })).statusCode, 401);
  assert.equal((await search('30301', { ...member, isLoggedIn: false })).statusCode, 401);
  assert.equal((await search('30301', { isLoggedIn: true, listMemberships: [7] })).statusCode, 403);
  assert.equal((await search('30301', { isLoggedIn: true })).statusCode, 403);
});

test('private fields never leave the function', async () => {
  const { body } = await search('30301');
  assert.doesNotMatch(JSON.stringify(body), /PRIVATE|owner|fee|status/i);
});

test('open, taken with options, and taken with none', async () => {
  const { body } = await search('30301');
  const [paws, bakery, trades] = body.results;
  assert.deepEqual([paws.available, paws.nearby.map((n) => n.zip)], [false, ['30030', '30080', '30060']]);
  assert.deepEqual([bakery.available, bakery.nearby], [true, []]);
  assert.deepEqual([trades.available, trades.nearby], [false, []]);
});

test('brand filter and unknown ZIP', async () => {
  assert.equal((await search('30301', member, 'Tidy Trades')).body.results.length, 1);
  assert.deepEqual((await search('99999')).body.results, []);
});

test('bad input is refused before the franchise system is called', async () => {
  for (const zip of ['', '3030', '30301-1234', "30301' OR 1"]) {
    assert.equal((await search(zip)).statusCode, 400, zip);
  }
  assert.equal((await main({ contact: member })).statusCode, 400);
});

test('a failure gives a plain message and no detail', async (t) => {
  t.mock.method(console, 'error', () => {});
  const key = process.env.TERRITORY_API_KEY;
  process.env.TERRITORY_API_KEY = 'wrong';
  const { statusCode, body } = await search('30301');
  process.env.TERRITORY_API_KEY = key;
  assert.equal(statusCode, 502);
  assert.doesNotMatch(body.error, /401|key|http/);
});

test('the page and the function work together', async () => {
  const base = `http://127.0.0.1:${servers.site.address().port}`;
  assert.match(await (await fetch(base)).text(), /Check a territory/);
  const url = `${base}/hs/serverless/search-territory?zip=30301&brand=`;
  assert.equal((await fetch(url)).status, 200);
  assert.equal((await fetch(url, { headers: { referer: `${base}/?guest` } })).status, 401);
});
