# People Analytics AI Atlas

An English-language skill map, evidence snapshot and anonymous survey on AI use in People Analytics. The evidence was curated through 11 December 2026.

- `index.html`, `style.css`, `app.js` and `evidence.json` are the static frontend. Serve the repository root over HTTP for development. For GitHub Pages, publish from the root of `main`.
- `evidence.json` contains the six work areas, 18 skills, source details and framework notes. Preserve the skill IDs when updating research. Adding a skill also requires adding its ID to the Worker.
- The frontend calls the public survey API on Cloudflare Workers. `backend/` contains the Worker, D1 database migration and integration tests. Run `npm test` from that directory.
- A submission stores its ratings, optional broad profile bands and a hash of a random retry nonce. Public reads return aggregate skill distributions and suppress filtered results below five responses.

The frontend is published on [GitHub Pages](https://lstehlik2809.github.io/people-analytics-ai-atlas/). The [survey API](https://people-analytics-ai-atlas-survey.ludek-stehlik.workers.dev/api/results) uses Cloudflare D1. The manual Deploy survey to Cloudflare workflow deploys and verifies the API.
