# Franchise territory portal

Franchise consultants need to know which territories are open. The answer sits in a private system, so they email someone and wait. This lets approved consultants check for themselves on a members-only HubSpot page.

![Territory search showing one taken, one available and one fully taken brand](docs/search.png)

## See it run

You need Node.js 22 or later. There is nothing to install.

    npm run demo

Open http://localhost:3000 and search 30301. Open http://localhost:3000/?guest to see what a logged-out visitor gets. The brands and territories are made up.

## How it works

1. The page sends the ZIP code to a HubSpot serverless function.
2. The function checks that the visitor is logged in and on the approved consultant list.
3. It asks the franchise system, using a key the browser never sees.
4. It sends back only what a consultant may know.

## The choices that matter

| Problem | What this does |
| --- | --- |
| Hiding the page doesn't protect the endpoint | The function checks the login itself |
| The franchise system also returns owners and fees | Only listed fields are passed on, and a test proves it |
| "Taken" is a dead end | Shows the nearest open ZIP codes |
| The franchise system is slow | Gives up after 8 seconds with a clear message |

## Put it on HubSpot

1. Add the three secrets named in `search-territory-hsmeta.json` with `hs secret add`.
2. Run `hs project upload`, then install the app.
3. Paste `page/territory-search.html` into a custom HTML module on a page that needs a login.

## Limits

- The demo's franchise system is invented. A real one needs its own address and field names.

Contains no employer or client code or data.
