/**
 * GET /hs/serverless/search-territory?zip=30301&brand=Bright+Paws
 *
 * The endpoint is public, so this function decides who gets an answer. It checks the
 * login, asks the franchise system, and returns only what a consultant may see.
 */
const TIMEOUT_MS = 8_000; // HubSpot stops the function at 15 seconds
const NEARBY = 3;

const reply = (statusCode, body) => ({
  statusCode,
  body,
  headers: { 'Cache-Control': 'private, no-store' },
});

function refusal(contact) {
  if (!contact?.isLoggedIn) return reply(401, { error: 'Please log in to search territories.' });
  const lists = (contact.listMemberships ?? []).map(String);
  if (!lists.includes(process.env.CONSULTANT_LIST_ID)) {
    return reply(403, { error: 'Your account is not approved for territory search yet.' });
  }
  return null;
}

function readQuery(params = {}) {
  // HubSpot passes each parameter as an array.
  const zip = String(params.zip?.[0] ?? '').trim();
  const brand = String(params.brand?.[0] ?? '').trim();
  if (!/^\d{5}$/.test(zip)) return { error: 'Enter a 5 digit ZIP code.' };
  if (brand.length > 80) return { error: 'That brand name is too long.' };
  return { zip, brand };
}

/** Only these fields leave the server. Owner names, fees and notes never do. */
function forConsultant(territory) {
  const open = territory.status === 'open';
  return {
    brand: territory.brand,
    available: open,
    nearby: open ? [] : (territory.nearby ?? [])
      .filter((n) => n.status === 'open')
      .sort((a, b) => a.miles - b.miles)
      .slice(0, NEARBY)
      .map(({ zip, city, miles }) => ({ zip, city, miles })),
  };
}

exports.main = async (context) => {
  const refused = refusal(context.contact);
  if (refused) return refused;
  const { zip, brand, error } = readQuery(context.params);
  if (error) return reply(400, { error });

  try {
    const url = new URL('/territories', process.env.TERRITORY_API_URL);
    url.searchParams.set('zip', zip);
    if (brand) url.searchParams.set('brand', brand);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${process.env.TERRITORY_API_KEY}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 404) return reply(200, { zip, results: [] });
    if (!response.ok) throw new Error(`Territory system answered ${response.status}`);
    const { territories } = await response.json();
    return reply(200, { zip, results: territories.map(forConsultant) });
  } catch (err) {
    // The detail goes to the log. The visitor gets something they can act on.
    console.error(`Territory search failed: ${err.message}`);
    return reply(502, { error: 'Search is not working right now. Please try again shortly.' });
  }
};
