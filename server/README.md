# AI server setup

The server publishes the site and the `api/` endpoints from the same address, so the browser code needs no server address.

| Endpoint | What it does |
| --- | --- |
| `GET api/status` | `"ai": true` when a key is set, `"ai": false` when it is not. `"layout"` says the same for sketch reading. It does not check that the key is valid. |
| `POST api/photo` | Takes `{image, prompt}`, passes it to Google Gemini and returns the answer unchanged. |
| `POST api/layout` | Takes `{image, room, w, l}` and returns where the furniture, windows and doors are in the sketch. |

Never put the key in chat, in code or on GitHub.

## Google key

1. Create an API key in [Google AI Studio](https://aistudio.google.com/).
2. Turn on billing for its project: the picture models have no free tier.
3. Set a monthly spending limit there too.

## On your computer

You need [Node.js](https://nodejs.org/) 22 or newer. In the repository folder:

1. Create a file named `.dev.vars` with the line `GEMINI_API_KEY=` followed by your key. Git ignores this file and the site does not serve it.
2. Run `npx wrangler@4 dev`.
3. Open http://localhost:8787. http://localhost:8787/api/status should show `"ai": true`.

## On the internet (Cloudflare Workers)

The order matters: do not add the key before sign-in protection is on. Otherwise anyone who knows the address can make pictures at your expense.

1. Create a free [Cloudflare](https://dash.cloudflare.com/) account and run `npx wrangler@4 deploy` in the repository folder.
2. In the Cloudflare dashboard, open Workers & Pages > eskiz > Access, choose "Protect this Worker behind Access" and "All traffic", and allow only the emails you want. Zero Trust must be on for the account (free for up to 50 users).
3. Open the site in a private window and check that it asks you to sign in.
4. Run `npx wrangler@4 secret put GEMINI_API_KEY` and paste the key when asked.
5. Sign in, check that `api/status` shows `"ai": true`, then make one picture.

GitHub Pages cannot run server code. A copy there keeps working without AI, because the `api/status` file says `{"ai":false}`.

## Optional settings

`LAYOUT_MODEL` (default `gemini-3.8-flash`), `PHOTO_MODEL` (default `gemini-nano-banana-2.1`) and `PHOTO_SIZE` (default `1K`; `2K` costs more).
