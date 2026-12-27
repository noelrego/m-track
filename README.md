# M-Track

Money Track app for daily usage.

## Structure

- `frontend`: React, Vite, and Tailwind CSS app.
- `backend`: NestJS API with MongoDB connection through Mongoose.
- `docker-compose.yml`: development setup that starts React, NestJS, and local MongoDB.
- `docker-compose.prod.yml`: production setup that starts the built frontend and backend directly.

## Development

Build and start the development containers with hot reload:

```bash
docker compose up -d --build
```

Or bring up only the side you want to work on:

```bash
docker compose up -d --build frontend
docker compose up -d --build backend
```

Follow frontend logs:

```bash
docker compose logs -f frontend
```

Follow backend logs:

```bash
docker compose logs -f backend
```

The apps are exposed at:

- Frontend: http://localhost:5173
- Backend: http://localhost:3000
- Backend health: http://localhost:3000/api/health
- Swagger API docs: http://localhost:3000/api/docs when `SWAGGER_ENABLED=true`

The source folders are bind-mounted into the containers, while `/app/node_modules`
uses anonymous Docker volumes so container dependencies are not overwritten by the
host filesystem.

After changing a package lockfile, refresh that container's dependency volume:

```bash
docker compose exec frontend npm ci
docker compose restart frontend
# Use backend in place of frontend for backend dependency changes.
```

Local npm scripts require Node.js `>=20.19.0`; the Dockerfiles use Node 22.

Development Compose overrides `MONGO_URI` to `mongodb://mongo:27017/m_track`
(or the database named by `MONGO_INITDB_DATABASE`) so it always uses the local
container, even when `backend/.env` contains a cloud connection. It also sets the
frontend API URL and backend CORS origins from `FRONTEND_PORT`/`BACKEND_PORT`.
The production Compose file and hosted environment configuration are unchanged.

## Feature access

In **Users → Create user** or **Edit user**, choose **User** and switch on
**House construction**, **AI Assist**, both or neither. Each missing setting
defaults off for new and existing regular users and on for admins. Root always
has both. Only active admins can change another non-root account's switches.
Turning a feature off preserves saved data.

**Before rollout**, review regular users who need continued access with the
[offline preview and release checklist](docs/feature-access-rollout.md).
The new rules take effect on the next API request, even for existing sessions.

To add a feature, register its key, label, description and admin default in
`backend/src/common/feature-access.ts`. Protect the controller with
`@RequireFeature`, add its browser path and API prefix in
`frontend/src/common/features.ts`, and gate the route and navigation.
The admin forms use the catalog returned by the API.

Run `npm --prefix frontend run test:access` for UI checks. With local development
containers running, `docker compose exec backend npm run test:access` checks
the offline preview and the API in a disposable local database with mocked AI.

## House construction

Open **House** on mobile or **Projects → House construction** on desktop
(`/house`). Each account has one private project. The API uses separate
`house_projects`, `house_bills` and `house_receipts` collections. House costs
stay out of daily expenses, journals and regular reports.

Set the whole-project budget or start by adding a bill. Budget left subtracts
the full value of each bill once. **Construction only** excludes **Land &
documents**. **Whole project** includes it. The **Stages** tab saves work
progress independently of spending.

- Choose **Water supply → Borewell** for drilling. Use **Fees & services** for
  the contractor. Split out casing pipes and pumps as materials, and wages as
  labour. Split amounts must add up to the full bill.
- For a ₹1,00,000 flooring marble bill with ₹5,000 paid in cash, select
  **Part paid**. Use **Log payment** on the same bill when the remaining
  ₹95,000 is paid. The history keeps both payments. Logging a payment only
  records it and never transfers funds.
- Attach a photo or PDF up to 20 MiB per receipt. Expand the optional fields
  for a separate initial payment date, reference and payment receipt.

Open **Bill details** from **Bills to pay**, **Expenses** (including **Paid**)
or **Vendors**. Use **Edit bill** to correct the amount, dates, work area,
subcategory, cost type or splits. The total cannot be less than recorded
payments. Correct individual entries in **Payment history** first if necessary.
**Log payment → Paid in full** records the remaining balance. **Clear all
payments** returns just this bill to unpaid after confirmation.

### Device receipts and backup

Under **Bill receipt** or **Payment receipt**, choose **View**, **Replace** or
**Remove**. The **Receipts** tab also offers these controls. You can save a bill
without an attachment and add one later. Deleting a payment removes its receipt.
Deleting a bill also removes the payment attachments. Review the confirmation.
Changes check the owner's bill revision. Reload if another device edited it.

New files stay in the signed-in account's browser storage on this site (OPFS,
with an IndexedDB fallback). Use HTTPS or localhost. Chrome on a phone visiting
a plain HTTP LAN address may lack secure storage APIs. Persistence is requested
where available but browsers may still evict files. Clearing site data, private
browsing, changing site address, profile or phone can make receipts unavailable.
Account folders separate users inside SpendWise. Anyone with access to the
browser profile or its storage may be able to read the files.

- PDFs are preserved byte for byte. JPG/JPEG, PNG and WebP are supported.
  AVIF and HEIC/HEIF depend on the browser decoder. Large photos may be
  resized to a 2560 px long edge and optimized as JPEG.
- **Receipts → Export ZIP → Download ZIP** saves the currently linked local
  files available here. Save every part (up to 96 MiB of content or 500 files
  per part). ZIPs are unencrypted. Keep them private. They contain no bill
  history and exclude legacy server receipts.
- On a new phone sign in to the same account, open **Receipts → Restore ZIP**
  and select each original ZIP. Restore checks the archive, account, active
  references and file integrity before filling missing files. Existing files
  are skipped. If interrupted, retry. Without a backup, **Replace** can link
  a new local file. Other devices' copies and downloaded backups are unaffected.
- MongoDB receives only an opaque random reference with an integrity digest
  and format extension. The API rejects multipart uploads. No migration is
  needed. Older **Server** receipts remain available across devices. Download
  a copy before replacing or removing one, as confirmation permanently removes
  its unreferenced MongoDB binary. There is no automatic bulk transfer.
- Local writes are verified before sending JSON. After an uncertain response,
  reload and check the bill before retrying. A fresh project read checks pending
  cleanup against current links, with a one-minute grace period for interrupted
  requests. If storage is full, free space or save without a receipt.

Run the calculation and suggestion tests with `npm --prefix frontend run test:house`.
With development containers running, use `docker compose exec backend npm run test:house`
for the authenticated API tests. They use a disposable, uniquely named local
MongoDB database and remove it after the run.

## Spending Journals

Spending journals group expenses for a trip, occasion, or visit across any dates.
The `/spending-journals` page opens on **Open** for both admins and regular users.
Choose **All** or **Closed** to find past journals. Expand an open journal
and use **Add expense** to record its entries with the usual
amount, date, category, notes, and tags. All categories except EMIs are supported.
Each journal shows its all-time total, category split, and paginated entries.
Journal counts and total spending also appear on the dashboard.

The optional **Journal** picker and the options API list only open journals.
Select **No journal** to unlink an expense. You can rename a journal or close
it when finished. Existing entries remain editable, including the option to move
them to an open journal. Reopen a closed journal to add or link more entries.
Deleting an entry deletes the
underlying expense and updates monthly reports as well as the journal total.

Data model: the `spending_journals` collection holds the owner, name, description,
and status. An optional `journalId` on the existing `expenses` collection links
each entry to one journal. There is no second expense copy or stored total to
synchronize. Existing documents need no migration. Monthly reports keep using
each expense's actual date, while journal totals span all dates, including any
future-dated entries. API access is scoped to the authenticated owner.

Routes (under `/api`):

- `POST /spending-journals` and `GET /spending-journals?page=1&limit=10`
- `GET /spending-journals/overview` and `GET /spending-journals/options`
- `PATCH /spending-journals/:journalId`
- `GET /spending-journals/:journalId/expenses?page=1&limit=10`
- `POST /spending-journals/:journalId/expenses`
- `PATCH /spending-journals/:journalId/expenses/:expenseId`
- `DELETE /spending-journals/:journalId/expenses/:expenseId`

Run the journal integration checks against a disposable local database:

```bash
docker compose exec backend npm run test:journals
```

These checks cover cross-month totals, existing reports and records, ownership,
pagination, editing, deletion, linking, and EMI exclusion. They do not modify the
development database.

Dates are stored in MongoDB as UTC BSON `Date` values. API responses should expose
date-time fields as ISO 8601 UTC strings, such as `2026-05-20T10:30:00.000Z`, and
the frontend should convert them for display.

Application logs are written to stdout/stderr in this format:

```text
[timestamp] - [info|debug|warn|error] - [file.ts:line Function.name] - "Message", {"optional":"data"}
```

This is enough for Render's built-in logs. Use `LOG_LEVEL=debug` locally and
`LOG_LEVEL=info` in production unless you need deeper diagnostics.

## AI Model Setup

AI Assist uses OpenRouter from the NestJS backend. The React app records or
collects text, sends that text to NestJS, and NestJS calls OpenRouter to convert
the message into a structured expense draft. OpenRouter and the selected model
receive the message, current draft and context including date, tags and categories.
Manual expense entry remains available. The AI service logs status and mode only,
and excludes request content, provider responses and raw errors.

`AI_ASSIST_DAILY_LIMIT` is a positive integer on the backend, defaulting to **20**
when absent or invalid. Each account, including admins, has a separate allowance
across sessions and API instances sharing MongoDB. Each draft request that
reaches the provider step uses one attempt, even on provider failure. A fallback
retry within that request is included. Denied requests, input validation failures,
missing categories and missing provider keys consume none. The API returns 429
at the limit. The allowance resets at midnight UTC. MongoDB stores only an
account/day key, count and expiry in `ai_daily_usage`, with TTL cleanup.

1. Create or log in to your OpenRouter account at https://openrouter.ai.
2. Open the OpenRouter dashboard and create an API key.
3. Copy the key once and store it only in environment variables. Do not commit
   real API keys to Git.
4. Choose a model. This project is configured to use this Google model by
   default:

```env
OPENROUTER_MODEL=google/gemini-3.1-flash-lite
```

5. Add these values to `backend/.env` for local development, or to the Render
   environment variables for production:

```env
OPENROUTER_API_KEY=sk-or-v1-your-openrouter-key
OPENROUTER_MODEL=google/gemini-3.1-flash-lite
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_APP_NAME=SpendWise
OPENROUTER_APP_URL=http://localhost:5173
```

For production, set `OPENROUTER_APP_URL` to the hosted frontend URL, such as the
Vercel URL or your custom domain. OpenRouter receives this value through the
`HTTP-Referer` header, and `OPENROUTER_APP_NAME` through the
`X-OpenRouter-Title` header.

6. Recreate the backend after changing env values:

```bash
docker compose up -d --force-recreate backend
```

Or on Render, redeploy/restart the NestJS service after saving the environment
variables.

7. Test through the React AI Assist page, or call the backend route directly with
   a token for an account with AI Assist enabled:

```bash
curl -X POST http://localhost:3000/api/aiassist/expense-draft \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"message":"I spent 100 rs on milk","localDate":"2026-06-25"}'
```

The backend sends the current user's active categories and tags to the model so
the model can return amount, date, category, tags, note, and clarification
status. If a selected OpenRouter model does not support strict structured output,
the backend retries once with a plain JSON prompt.

## Root Admin Setup

The first admin user is created through a seed script. There is no public
registration route for root admin creation.

1. Set these backend environment variables in `backend/.env` for local
   development, or in Render environment variables for production:

```env
ROOT_ADMIN_USERNAME=rootadmin
ROOT_ADMIN_EMAIL=rootadmin@example.com
ROOT_ADMIN_PASSWORD=change-this-root-password
ROOT_ADMIN_FIRST_NAME=Root
ROOT_ADMIN_LAST_NAME=User
```

`ROOT_ADMIN_PASSWORD` must be at least 12 characters.

2. Make sure the backend also has a valid database connection:

```env
MONGO_URI=mongodb://mongo:27017/m_track
```

For MongoDB Atlas, use the Atlas connection string instead.

3. Start the backend container setup if it is not already running:

```bash
docker compose up -d --build backend
```

4. Run the local root-admin seed command:

```bash
docker compose exec backend npm run seed:root-admin
```

The script creates exactly one root admin. It is safe to run again; if a root
admin already exists, it logs that the user already exists and does not create a
second root admin.

For Render, set the same `ROOT_ADMIN_*` variables and `MONGO_URI`, then run this
command from the deployed backend service shell or a one-off job:

```bash
npm run seed:root-admin:prod
```

If the Render service root is the repository root instead of the `backend`
folder, run:

```bash
cd backend && npm run seed:root-admin:prod
```

5. Log in with the seeded root admin:

```bash
curl -X POST http://localhost:3000/api/login \
  -H "Content-Type: application/json" \
  -d '{"username":"rootadmin","password":"change-this-root-password"}'
```

Do not create the root admin manually in MongoDB unless you also hash the
password correctly. The seed script handles password hashing and required role
flags.

## Backend Auth

Auth transport is configurable:

- `JWT_TRANSPORT=cookie`: set the JWT as an HttpOnly cookie and return user profile data.
- `JWT_TRANSPORT=bearer`: return user profile data plus a `token` field.

The React app uses cookie auth and does not store JWTs in browser storage. It
stores the non-sensitive login profile in Zustand persisted local storage under
`m_track_auth_user`.

For cookie auth, the backend reads `JWT_COOKIE_NAME`, `JWT_COOKIE_MAX_AGE_MS`,
`JWT_COOKIE_SECURE`, `JWT_COOKIE_SAME_SITE`, and optional `JWT_COOKIE_DOMAIN`.
In local development, `cookie` works with `JWT_COOKIE_SECURE=false` and
`JWT_COOKIE_SAME_SITE=lax`. For Vercel + Render over HTTPS, use
`JWT_COOKIE_SECURE=true`, a strict `CORS_ORIGIN`, and usually
`JWT_COOKIE_SAME_SITE=none` unless both apps share the same site through custom
domains.

Swagger is available at `/api/docs` only when `SWAGGER_ENABLED=true`. Protected
routes are documented with Bearer and cookie security schemes so Swagger can be
used with either `JWT_TRANSPORT` setting. In cookie mode, logging in from Swagger
sets the HttpOnly cookie in the browser; after that, Swagger requests to
protected routes send the cookie automatically.

User onboarding is admin-only:

```bash
curl -X POST http://localhost:3000/api/admin/users \
  -H "Authorization: Bearer <adminAccessToken>" \
  -H "Content-Type: application/json" \
  -d '{"username":"jane.user","password":"strongpass123","emailid":"jane@example.com","firstName":"Jane","lastName":"User","role":"user"}'
```

Admin user-management routes:

- `POST /api/admin/users`
- `GET /api/admin/users`
- `GET /api/admin/users/:userId`
- `PATCH /api/admin/users/:userId`
- `PATCH /api/admin/users/:userId/deactivate`

These routes require a valid JWT and a currently active admin account.

Admin category routes:

- `POST /api/admin/categories`
- `GET /api/admin/categories`
- `GET /api/admin/categories/:categoryId`
- `PATCH /api/admin/categories/:categoryId`
- `DELETE /api/admin/categories/:categoryId`

Category delete is a soft delete. Old expenses keep their category history, while
new expenses can only use active categories.

Authenticated category selection route:

- `GET /api/categories`

This route is available to both admins and users so the expense form can show
active categories.

## Expense Tracking APIs

Money is stored as paise integers. For example, INR `125.00` is sent and stored
as `12500`.

User-owned tag routes:

- `POST /api/tags`
- `GET /api/tags`
- `GET /api/tags/:tagId`
- `PATCH /api/tags/:tagId`
- `DELETE /api/tags/:tagId`

Deleting a tag removes that tag from old expenses owned by the same user.

User-owned expense routes:

- `POST /api/expenses`
- `GET /api/expenses/recent?month=2026-05&limit=10`
- `GET /api/expenses/monthly-summary?month=2026-05`
- `GET /api/expenses/:expenseId`
- `PATCH /api/expenses/:expenseId`
- `DELETE /api/expenses/:expenseId`

Expense dates use `YYYY-MM-DD`, and reports use calendar month boundaries:
day `1` through the last day of that month in UTC.

Check the current session:

```bash
curl http://localhost:3000/api/me \
  -H "Authorization: Bearer <token>"
```

Use the returned token on protected routes:

```bash
curl http://localhost:3000/api/temp \
  -H "Authorization: Bearer <token>"
```

`/api/temp` is mounted only when `NODE_ENV` is not `production`.

Routes are protected by JWT by default. Add `@Public()` to a controller or route
handler when it should bypass JWT auth:

```ts
@Public()
@Get('health')
getHealth() {
  return this.appService.getHealth();
}
```

## Production

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Production exposes the frontend through Nginx on http://localhost:8080 and runs the
NestJS app with `node dist/main`.

## Environment Files

Starter env files are included for local development:

- `.env.example`
- `frontend/.env.example`
- `backend/.env.example`

The matching `.env` files are present locally for Docker Compose and are ignored by
Git.
