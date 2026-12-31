# AI server setup

The server publishes the site and the `api/` endpoints from the same address, so the browser code needs no server address.

| Endpoint | What it does |
| --- | --- |
| `GET api/status` | `"ai": true` when pictures are on, `"layout": true` when sketch reading is on, `"design": true` when AI chooses the designs. All need a key and a password. It does not check that the key is valid. |
| `POST api/photo` | Takes `{image, prompt}`, passes it to Google Gemini and returns the answer unchanged. |
| `POST api/layout` | Takes `{image, room, w, l}` and returns where the furniture, windows and doors are in the sketch. |
| `POST api/design` | Takes `{room, w, l, style, items, wishes, text, avoid}` and returns four designs: colours, finishes and furniture models from the lists in `design.js`. |

Never put the key or the password in chat, in code or on GitHub.

## Password

`SITE_PASSWORD` is one shared password for the whole site. The browser asks for it; the user name can be anything. Without it the site is open and AI stays off, even if a key is set. AI also stays off if the password is shorter than 12 characters, because a short one is easy to guess. Changing the password locks out everyone who has the old one.

## Google key

Create an API key in [Google AI Studio](https://aistudio.google.com/). Then choose:

- **Without billing:** only sketch reading and design choice work, within a daily limit. Set `PHOTO_MODEL` to `off`, so the app keeps making pictures on the device instead of failing. On the free tier Google may use the sketches to improve its products and people may review them, so do not send client drawings. When designs are made, the client's written wishes are sent (`text`, at most 1000 characters), with key words from a fixed list in `design.js` (`wishes`). The browser first removes the client's name, phone numbers, e-mail addresses and links. It cannot recognise other names or private details, so the page asks not to write them.
- **With billing:** pictures work too, and Google does not use the content to improve its products. Set a monthly spending limit.

## On your computer

You need [Node.js](https://nodejs.org/) 22 or newer. In the repository folder:

1. Create a file named `.dev.vars` with two lines: `SITE_PASSWORD=` followed by any password of 12 characters or more, and `GEMINI_API_KEY=` followed by your key. Git ignores this file and the site does not serve it.
2. Run `npx wrangler@4 dev`.
3. Open http://localhost:8787 and enter the password. http://localhost:8787/api/status should show `"ai": true`.

## On the internet (Cloudflare Workers)

1. Create a free [Cloudflare](https://dash.cloudflare.com/) account and run `npx wrangler@4 deploy` in the repository folder.
2. In the Cloudflare dashboard, open Workers & Pages > eskiz > Settings > Variables and Secrets. Add `SITE_PASSWORD` as a secret.
3. Open the site in a private window and check that it asks for the password.
4. Add `GEMINI_API_KEY` as a secret in the same place. Without billing, also add `PHOTO_MODEL` with the value `off`.
5. Check that `api/status` shows what you turned on.

GitHub Pages cannot run server code. A copy there keeps working without AI, because the `api/status` file says `{"ai":false}`.

## Optional settings

`LAYOUT_MODEL` (default `gemini-3.8-flash`), `DESIGN_MODEL` (default: the same as `LAYOUT_MODEL` if that is set, otherwise `gemini-3.5-flash-lite`), `PHOTO_MODEL` (default `gemini-nano-banana-2.1`, `off` turns AI pictures off) and `PHOTO_SIZE` (default `1K`; `2K` costs more).
