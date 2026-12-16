# Invitation API
The only online portion of multiplayer. A Cloudflare Worker with D1 stores the short-lived offer and reply. The public game has the API URL in public/game.mjs.
Deploy the SQL migration before serving worker.mjs, bound to DB. The API uses the verified Cloudflare client network, hashed host/guest tokens, expiration, rate limits and host acceptance. Never route match data here. No listing or discovery endpoints exist.
