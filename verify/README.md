# Original Plus verify

Product check page and owner dashboard for verify.originalplus.co.tz.

- Customers: scan the QR on a label, scratch, type the 10 digits, get the answer on screen and by SMS.
- Owner: `/admin`. Home, Insight and Products dashboards, plus activity, alerts, labels and account.

## Where things live

| Part | Place |
|---|---|
| Website | Vercel project `original-plus-verify`, team `africanus-s-projects`, region Dublin |
| Database | Its own `originalplus` section in Supabase, opened by the user `originalplus_app`, which can only see that section |
| SMS | `server/`, a small service on the SMS server that sends as UJUMBE. The installer is a template, the filled copy is in `.local/` on this Mac |
| Private settings | `.env.live` on this Mac (never committed) and the Vercel project |

Keep a safe copy of `.env.live`. Without `CODE_SECRET` every printed label stops working, and without `PRINT_KEY` labels cannot be printed again.

## Commands

```
npm run dev          local site on port 3100, reads .env.local
npm test             check engine tests, local test database only
npm run typecheck
vercel deploy --prod --scope africanus-s-projects
```

`scripts/setup-db.mjs` creates the database section, `scripts/seed.mjs` adds the products and the owner login, and `scripts/demo-labels.mts` makes the four-label demo sheet.
