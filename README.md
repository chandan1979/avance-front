# Overt Voice – Customer Calling Admin (Frontend)

React + Vite admin dashboard. Code is organised **feature-first**.

```
src/
├── main.jsx                      # entry point
├── app/
│   └── App.jsx                   # auth gate: AuthPage ↔ AdminLayout, logout
├── layouts/
│   └── AdminLayout/              # shell: sidebar + page routing (+ its CSS)
├── features/                     # one folder per business feature
│   ├── auth/                     # sign in, register, forgot password
│   ├── dashboard/
│   ├── leads/
│   ├── customers/
│   ├── calls/
│   ├── batch/
│   ├── users/
│   ├── reports/
│   ├── agent-configuration/      # configure agent, calling rules, languages
│   ├── settings/
│   └── help-support/
├── shared/                       # reused across features
│   ├── components/               # Icon
│   ├── services/                 # api.js
│   └── utils/                    # downloadCsv
├── styles/
│   └── index.css                 # global base styles + responsive overrides
└── .env                          # Vite env dir (see vite.config.js)
```

Conventions
- Each feature keeps its page (`XxxPage.jsx`), styles (`XxxPage.css`), constants and data next to it.
- Anything used by more than one feature lives in `shared/`.
- `styles/index.css` is imported last in `main.jsx` on purpose: its responsive overrides must come after all feature CSS.

## Scripts
- `npm run dev` – start dev server
- `npm run build` – production build
- `npm run lint` – oxlint
- `npm run check` – run lint, unit tests, the production build, and Playwright in one command
- `npm run test:e2e` – Playwright tests with mocked API responses

Install Chromium with `npx playwright install chromium` before the first test run. To test an existing preview or dev server, set `E2E_BASE_URL` to its URL. Run a separate smoke test against staging to verify the live backend and email delivery.

The frontend uses `/avance/api/v1` for all API requests. In local development, Vite forwards those requests to `http://localhost:8000/api/v1` using `API_PROXY_UPSTREAM_PATH` in `src/.env.development`. Restart Vite after changing the environment. Omit the upstream override if the backend already serves the Avance prefix.

For staging and production, set `VITE_API_URL` to the public HTTPS API base ending in `/avance/api/v1`. The deployed gateway must serve that prefix. Use `VITE_USE_PROXY=true` when the frontend and gateway share an origin, or `false` for a separate API origin. The browser client expects JSON payload encryption to be disabled.
