# RAMP CORE OS: frontend

The web app for RAMP CORE OS, a production dashboard for fashion styles. Upload a tech pack or BOM spreadsheet, and the app shows each project's BOM lines, what's still missing, material status, costs, tasks and vendors.

- **New to the app?** Read the [user guide](docs/USER_GUIDE.md). It walks through a full upload and review with screenshots.
- **Backend:** the Flask API lives in the separate `RampBackEnd` repository. This app only talks to it through `/api`.

Built with React 19, React Router 7 and Vite. Tests use Vitest and Testing Library.

## Run it locally

You need **Node 24** (the same version CI uses) and a running copy of the backend.

1. **Start the backend.** In the `RampBackEnd` repository, follow its README to set up the database, then run `python run.py`. It listens on `http://127.0.0.1:5000`.
2. **Install and start the frontend:**

   ```sh
   npm install
   npm run dev
   ```

3. **Open http://localhost:5173** and log in with your username and password. Accounts live in the backend database. Once you're logged in as an admin, add more from the **Users** page.

For sample data, the backend's `scripts/import_files.py` imports the tech packs in its `files/` folder. You can also upload them yourself from **New project**, as the user guide shows.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 5173, with hot reload and the `/api` proxy |
| `npm test` | Runs every test once (Vitest + jsdom) |
| `npm run lint` | ESLint |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serves the production build locally |

CI (`.github/workflows/ci.yml`) runs `npm ci`, `npm test` and `npm run build` on every pull request. Lint isn't part of CI, so run `npm run lint` before you push.

## How the frontend reaches the API

Every request goes to a relative path under `/api` (see `src/api.js`). The app never contains the backend's address. Who answers `/api` depends on where the app runs:

| Where | Who forwards `/api` | Set in |
| --- | --- | --- |
| Local (`npm run dev`) | The Vite dev server, to `http://127.0.0.1:5000` | `vite.config.js` (`server.proxy`) |
| Live site (Vercel) | A Vercel rewrite, to the Railway backend | `vercel.json` |

Because the browser only ever sees one origin, the backend's session cookie works without cross-site cookie settings.

- **Login** uses a session cookie. `api.js` sends it with `credentials: 'same-origin'`, which is why `/api` must stay on the same origin as the app.
- **Writes** (POST, PATCH, DELETE) need a CSRF token. `api.js` fetches it from `/api/csrf-token`, sends it in the `X-CSRFToken` header, and fetches a fresh one and retries once if the token has expired.
- **Uploads** send `FormData`. The browser sets the multipart header itself.

### Port 5000 is busy on macOS

macOS uses port 5000 for AirPlay Receiver. If the backend can't start or `/api` returns 403 from "AirTunes", either turn off AirPlay Receiver (System Settings → General → AirDrop & Handoff), or run Flask on another port and point the proxy at it in `vite.config.js`:

```js
proxy: {
  '/api': 'http://127.0.0.1:5001',
},
```

Keep that change on your machine and don't commit it.

The proxy uses `127.0.0.1` rather than `localhost` on purpose: Node can resolve `localhost` to IPv6, which the Flask dev server doesn't listen on.

## Hosting (Vercel)

The live site is **https://ramp-front-end-xi.vercel.app**, a static build on Vercel:

- **Build:** Vercel runs `npm run build` and serves `dist/`. No environment variables are needed.
- **API:** `vercel.json` rewrites `/api/:path*` to `https://rampbackend-production.up.railway.app/api/:path*`. To point the live site at a different backend, change that URL.
- **Page links:** every other path is rewritten to `/index.html`, so React Router handles links such as `/projects/12` and reloads don't 404.
- **Backend side:** the Railway service runs the Flask app with Gunicorn. Its `FRONTEND_URL` environment variable must be the Vercel site's address so CORS allows it.

## Project layout

```
src/
  api.js              fetch wrapper: /api prefix, cookies, CSRF token, JSON or FormData
  App.jsx             routes
  auth/               login state, RequireAuth / RequireAdmin route guards
  components/         shared pieces: Layout, EditForm, TaskList, UploadList, ImageGallery
                      and helpers (bomStatus, categories, costs, sourcing, tasks, vendors)
  pages/              one file per screen, each with its tests next to it
  test/setup.js       Testing Library setup and test time limits
docs/
  USER_GUIDE.md       how to use the app, with screenshots
  images/             screenshots used by the guide
```

New fields from the backend are shown only once the API starts sending them. For example, the cost columns appear once lines have `cost_per_unit` or `material_yield`. That lets the frontend merge before the matching backend change.

## Updating the user guide

The screenshots in `docs/images/` come from a local copy running the sample tech packs. When a screen changes, retake its screenshot at a 1280–1440 px wide window, keep the same file name, and check that the guide's steps still match.
