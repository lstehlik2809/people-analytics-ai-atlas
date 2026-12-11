# People Analytics AI Atlas

An English-language skill map, evidence snapshot and anonymous survey on AI use in People Analytics. The evidence was curated through 11 December 2026.

- `index.html`, `style.css`, `app.js` and `evidence.json` are the static frontend. Serve the repository root over HTTP for development. For GitHub Pages, publish from the root of `main`.
- `evidence.json` contains the six work areas, 18 skills, source details and framework notes. Preserve the skill IDs when updating research. Adding a skill also requires adding its ID to the Worker.
- The frontend calls the public survey API on ChatGPT Sites. `backend/` contains the Worker, D1 database migration and integration tests. Run `npm test` from that directory.
- A submission stores its ratings, optional broad profile bands and a hash of a random retry nonce. Public reads return aggregate skill distributions and suppress filtered results below five responses.

The deployed frontend and API are available at [People Analytics AI Atlas](https://people-analytics-ai-atlas-survey.louies2809.chatgpt.site/).
