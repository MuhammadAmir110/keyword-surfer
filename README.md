# SERP Lantern

SERP Lantern is a deployable web tool that accepts any domain or page URL and tries to surface the keywords connected to it.

## What this project does

- If `DATAFORSEO_LOGIN` and `DATAFORSEO_PASSWORD` are configured, the backend calls DataForSEO's Google Ranked Keywords endpoint and returns live ranking rows for the requested domain or page.
- If those credentials are missing, the backend falls back to extracting weighted keyword ideas from the target page itself.
- The frontend then shows summary cards, notes, a searchable table, and CSV export.

## Important limitation

Ranking keywords for "any website" are not directly available from the website alone. That data normally comes from an SEO provider with its own SERP index. This project is honest about that:

- `ranking` mode = provider-backed keyword rankings
- `fallback` mode = on-page content extraction only

## Why DataForSEO was wired in

DataForSEO's official Ranked Keywords endpoint is designed to return the keywords that a domain or webpage ranks for, and its documentation also notes that ranked-keyword data is updated weekly.

- Official docs: [DataForSEO Ranked Keywords endpoint](https://docs.dataforseo.com/v3/dataforseo_labs-google-ranked_keywords-live/)
- Help article: [How to pull ranked keywords](https://dataforseo.com/help-center/how-to-pull-ranked-keywords-from-ai-overviews)

## Files

- `index.html` = UI shell
- `styles.css` = visual design and responsive layout
- `app.js` = browser logic, rendering, CSV export
- `api/keywords.js` = serverless endpoint for provider lookup and fallback extraction
- `.env.example` = required environment variable names

## Deploy on Vercel

1. Import this folder into Vercel.
2. Add these environment variables:
   - `DATAFORSEO_LOGIN`
   - `DATAFORSEO_PASSWORD`
3. Deploy.
4. Open the site and submit any domain or page URL.

Do not open `index.html` directly with a double-click. The UI calls `/api/keywords`, so it needs to run on a host that serves the serverless endpoint.

## Local notes

- This workspace did not include Node or Python, so the project was built as plain static files plus a serverless API entry.
- The UI caps requests at `1000` rows per lookup because DataForSEO documents `1000` as the maximum `limit` per request on this endpoint.
- If you want true "all keywords" pagination beyond 1000 rows, the backend can be extended with multiple offset requests, but that will increase provider cost.
