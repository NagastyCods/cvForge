# CVForge

CVForge is a web app for writing an ATS-friendly CV, previewing it in several templates, and paying before the clean PDF or DOCX is generated. The preview in the builder is real HTML. The download route checks payment on the server, so removing the watermark in the browser does not produce a file.

The stack is vanilla HTML, CSS, and ES modules on the client, and Node.js, Express, MongoDB, and Mongoose on the server.

## What you can do

- Register, verify email, sign in, reset a password. Sessions use an access JWT and a rotating refresh JWT, both in httpOnly cookies.
- Build more than one CV. The sample document is filled in so the first screen is not blank.
- Edit with a live A4 preview, undo/redo, autosave, and version restore.
- Switch among six templates (Classic ATS, Modern, Minimal, Executive, Creative, Compact) without losing data.
- Ask the writing assistant for a summary, tighter bullets, a job-description tailor, an ATS score, a proofread, or a Pro cover letter. Five assists a day on the free plan. Limits are enforced on the server.
- Import a PDF or DOCX, or paste profile text.
- Pay with Paystack (cards and mobile money). Stripe is a second provider behind the same checkout functions. Local development can use mock checkout.
- Download PDF (Puppeteer) or DOCX only after the server confirms entitlement. Links expire in 10 minutes.
- Share a public CV link and QR code.
- Export or delete your account. Admins can see revenue, users, coupons, prices, template flags, and AI usage.

API reference: [http://localhost:3000/api/docs](http://localhost:3000/api/docs) after the server is running.

## Project layout

```
client/                 pages, CSS, and browser modules
shared/                 CV schema, templates, ATS score (used by both sides)
server/src/             Express app, MVC folders, payments, AI, PDF
server/scripts/seed.js  templates, coupons, admin, sample CV
server/tests/           payment signatures, entitlement, AI input guards
```

## Requirements

- Node.js 20 or newer
- MongoDB 7 (local install, Docker, or MongoDB Atlas)
- Chromium or Google Chrome for PDF export

## Run it locally

```bash
cp .env.example .env
npm install
```

Puppeteer’s browser download and bcrypt’s build script are install scripts. If your package manager skips them, approve and rerun:

```bash
npm install-scripts approve bcrypt puppeteer
npm install
```

On Windows, if Chrome is already installed, set this in `.env` instead of downloading Chromium:

```
PUPPETEER_EXECUTABLE_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe
```

If you do not have MongoDB or Docker yet, this starts a temporary database, seeds it, and serves the app:

```bash
npm run dev:memory
```

Start MongoDB. With Docker:

```bash
docker compose up mongo -d
```

Or point `MONGODB_URI` at an Atlas cluster.

```bash
npm run seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Seeded accounts (change these before any real deploy):

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@cvforge.local | ChangeMe!234 |
| Free demo | demo@cvforge.local | DemoPass!234 |

`PAYMENTS_MODE=mock` is the default when no Paystack key is set. Checkout redirects to a local return page and unlocks the CV without a charge. Mock mode is refused when `NODE_ENV=production`.

Without `AI_API_KEY`, writing help stays on the server and only rewrites text you already provided. It does not call an external model and it does not invent employers or metrics.

Confirmation and password-reset emails require a configured SMTP server. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, and `MAIL_FROM` in the deployment environment. For Gmail, use `smtp.gmail.com`, port `465`, `SMTP_SECURE=true`, and a Google App Password (not your account password). Without `SMTP_HOST`, messages are printed in the server log; local signup also displays a one-time verification link. Signup now reports failed delivery and offers a resend action instead of silently claiming the email was sent.

Coupons from the seed: `WELCOME20` (20% off) and `LAUNCH50` (50% off the annual plan).

## Tests

```bash
npm test
```

The tests cover Paystack and Stripe webhook signatures, coupon math, download entitlement (free, expired, subscription, single-CV unlock, admin), and AI input limits. User text is kept out of the system prompt.

## Payments

Default provider is Paystack.

1. Create a Paystack account and copy the secret key into `PAYSTACK_SECRET_KEY`.
2. Set `PAYMENTS_MODE=live` and `PAYMENT_PROVIDER=paystack`.
3. In the Paystack dashboard, set the webhook URL to `https://YOUR_DOMAIN/api/v1/payments/webhook`.
4. Paystack signs the raw body with HMAC-SHA512. The app checks `x-paystack-signature` against `PAYSTACK_WEBHOOK_SECRET` (defaults to the secret key).
5. The browser returns to `/checkout/return`. That page calls `POST /api/v1/payments/verify`, which asks Paystack whether the reference succeeded. The webhook does the same unlock, and it is safe to receive both.

Amounts are computed on the server in major units (cedis by default) and sent to Paystack in pesewas. A paid amount that is lower than the invoice is rejected.

To use Stripe instead:

```
PAYMENT_PROVIDER=stripe
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

Use a currency Stripe supports (GHS is a Paystack currency). The webhook endpoint is the same URL; Stripe’s `Stripe-Signature` header is verified separately. Listen for `checkout.session.completed`.

## AI provider

```
AI_PROVIDER=openai
AI_API_KEY=sk-...
AI_MODEL=gpt-4o-mini
```

or

```
AI_PROVIDER=anthropic
AI_API_KEY=sk-ant-...
AI_MODEL=claude-sonnet-4-5
```

`AI_BASE_URL` overrides the API host if you use a proxy. Inputs are length-capped and wrapped in `<data>` tags. The system prompt is a constant. Daily caps: free 5, single-CV 25, monthly 80, annual 150, admin 1000. Change them with `AI_LIMIT_*`.

## Email

```
SMTP_HOST=smtp.example.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=
SMTP_PASS=
MAIL_FROM="CVForge <no-reply@example.com>"
```

Verification, password reset, receipts, and refund decisions go through Nodemailer.

## Deploy

The Docker image installs Debian Chromium and runs as a non-root user. Give the service at least 2 GB of RAM so Puppeteer can print a PDF.

### Railway

`railway.toml` tells Railway to build the Dockerfile, wait for `GET /health`, and run the idempotent seed before each deploy. The process listens on Railway’s `PORT`.

1. Create a MongoDB Atlas cluster and allow `0.0.0.0/0`. Railway does not have a fixed outbound IP.
2. Push this repository to GitHub. In Railway, choose **New Project → Deploy from GitHub repo**. Do not set a start command or a builder. The root `Dockerfile` is detected, and `railway.toml` supplies the health check.
3. Open the service → **Settings** and set the memory limit to at least **2 GB**.
4. Generate a public domain (`https://something.up.railway.app`). Then set variables:
   - `MONGODB_URI`
   - `APP_URL` and `CLIENT_ORIGIN`, both exactly that `https://` origin, with no trailing slash
   - `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (two different long random strings)
   - `PAYMENTS_MODE=live` plus Paystack test or live keys
   - `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` before the first deploy
   Leave `PUPPETEER_EXECUTABLE_PATH` unset. The image already points Puppeteer at `/usr/bin/chromium`. `NODE_ENV=production` is set in the image. Production refuses to boot if payments are still in mock mode or the JWT secrets are the placeholders.
5. Deploy. The pre-deploy command seeds templates, coupons, the admin, and the demo CV. It does not reset an account that already exists.
6. Sign in as the admin and change that password. Paystack webhook: `https://YOUR_DOMAIN/api/v1/payments/webhook`.
7. When you attach a custom domain, change `APP_URL` and `CLIENT_ORIGIN` to that origin and redeploy.

If the public URL shows **Application failed to respond**:

- Delete a `PORT` variable if you added one. Railway sets `PORT` itself.
- Open the generated domain in the service settings. If its target port is `3000`, clear that custom port and redeploy. The app listens on the injected `PORT`, on `0.0.0.0`.
- Open the deploy logs. A missing `MONGODB_URI`, or `PAYMENTS_MODE` left on `mock`, stops the process before it can accept connections.

### Render with Docker

1. Create a MongoDB Atlas cluster and allow the host’s IP (or `0.0.0.0/0` if the platform uses dynamic egress).
2. New web service from this repo, using the Dockerfile. Give it at least 2 GB of RAM.
3. Set `MONGODB_URI`, `APP_URL`, `CLIENT_ORIGIN`, both JWT secrets, and `PAYMENTS_MODE=live` with Paystack or Stripe keys.
4. `PUPPETEER_EXECUTABLE_PATH` is already `/usr/bin/chromium` inside the image.
5. Run `npm run seed` once in the shell, or locally against the same `MONGODB_URI`.
6. Paystack webhook: `https://YOUR_DOMAIN/api/v1/payments/webhook`

### Vercel

Vercel runs the Express app in `index.js` as a function. It does not run `npm start`, and it has no durable disk, so photos are stored on the CV document and PDFs use `@sparticuz/chromium`.

1. Create a MongoDB Atlas cluster and set Network Access to allow access from anywhere (`0.0.0.0/0`). Vercel functions do not have a fixed IP.
2. Import this Git repository in Vercel. Leave the framework preset on Express (or Other). Do not set a custom start command, build command, or output directory. `vercel.json` already skips the full Chrome download and gives PDF generation 60 seconds.
3. Add the production variables from `.env.example`:
   - `NODE_ENV=production`
   - `MONGODB_URI`
   - `APP_URL` and `CLIENT_ORIGIN` set to `https://your-project.vercel.app` (or your custom domain)
   - `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`
   - `COOKIE_SECURE=true`
   - `PAYMENTS_MODE=live` and Paystack test or live keys. Production refuses to boot in mock mode.
4. In the project’s Functions settings, set memory to at least 1769 MB. Chromium needs it, and the PDF route will time out or crash on the smaller default.
5. From your own machine, with `MONGODB_URI` pointing at the same Atlas database, run `npm run seed` once. Change the seeded admin password after that.
6. Paystack webhook: `https://your-project.vercel.app/api/v1/payments/webhook`
7. Add the custom domain in Vercel, then change `APP_URL` and `CLIENT_ORIGIN` to that `https://` origin and redeploy.

The Hobby plan’s function size limit is 250 MB uncompressed. The Chromium package is included on purpose and fits under that. If a deploy is rejected for duration, the plan’s maximum is below 60 seconds; raise the plan or lower `functions.index.js.maxDuration` in `vercel.json`.

### Without Docker

Install Node 20, set `PUPPETEER_EXECUTABLE_PATH` to a Chrome or Chromium binary, and use the same environment variables. Start with `npm start`.

### Atlas

Use the SRV connection string as `MONGODB_URI`. The database name can stay `cvforge`.

## Security notes

- Access and refresh cookies are httpOnly and `SameSite=Lax`. State-changing requests must echo the `csrfToken` cookie in `X-CSRF-Token`.
- Helmet, CORS, rate limits, express-validator, mongo sanitize, and an HTML stripper run on the API.
- Download URLs are random tokens stored as hashes and re-check entitlement when the file is generated.
- Production boot refuses the default JWT secrets and mock payments.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Restart the server when files change |
| `npm start` | Production start |
| `npm run seed` | Templates, pricing, coupons, admin, sample CVs |
| `npm test` | Unit tests |

## CV JSON

Templates all read this shape:

```json
{
  "personal": { "fullName": "", "headline": "", "email": "", "phone": "", "location": "", "linkedin": "", "github": "", "portfolio": "", "website": "" },
  "summary": "",
  "education": [{ "institution": "", "location": "", "degree": "", "gpa": "", "start": "YYYY-MM", "end": "YYYY-MM", "current": false }],
  "skills": [{ "category": "Languages", "items": [] }],
  "experience": [{ "title": "", "company": "", "link": "", "linkLabel": "Website", "start": "", "end": "", "current": false, "bullets": [] }],
  "projects": [{ "title": "", "organization": "", "link": "", "linkLabel": "Project", "bullets": [] }],
  "certificates": [{ "title": "", "issuer": "", "link": "", "linkLabel": "Certificate", "date": "", "bullets": [] }],
  "customSections": [{ "id": "", "key": "volunteering", "title": "", "entries": [] }]
}
```

Theme fields: `accent`, `font`, `fontSize`, `lineSpacing`, `margin`, `dateFormat` (`MMM YYYY`, `MM/YYYY`, `YYYY`), `pageSize` (`A4` or `Letter`).
