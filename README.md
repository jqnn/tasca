<div align="center">

# tasca

**Template-driven process management for IT and operations teams.**

Define a checklist once, run it as often as you need, and keep a full record of who did what and when.

[![CI](https://github.com/jqnn/tasca/actions/workflows/ci.yaml/badge.svg?branch=main)](https://github.com/jqnn/tasca/actions/workflows/ci.yaml)
[![Docker Build](https://github.com/jqnn/tasca/actions/workflows/build.yaml/badge.svg?branch=main)](https://github.com/jqnn/tasca/actions/workflows/build.yaml)
[![Container image](https://img.shields.io/badge/ghcr.io-jqnn%2Ftasca-2496ED?logo=docker&logoColor=white)](https://github.com/jqnn/tasca/pkgs/container/tasca)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[Live demo](https://tasca.alytic.de) · [REST API reference](docs/API.md) · [Report a bug](https://github.com/jqnn/tasca/issues)

</div>

---

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Quick start (Docker)](#quick-start-docker)
- [Configuration](#configuration)
- [Deployment](#deployment)
  - [First start and setup](#first-start-and-setup)
  - [Database migrations](#database-migrations)
  - [Reverse proxy and rate limiting](#reverse-proxy-and-rate-limiting)
- [Upgrading an existing installation](#upgrading-an-existing-installation)
- [REST API](#rest-api)
- [Demo mode](#demo-mode)
- [Development](#development)
- [Project structure](#project-structure)
- [Contributing](#contributing)
- [Security](#security)
- [License](#license)

---

## Overview

**tasca** turns recurring, multi-step work into repeatable processes. Teams create **templates** made up of fields and tasks; each run of a template becomes a **process** that is worked through step by step until it is completed and, if required, signed off.

Typical use cases:

- **Onboarding and device setup:** provision PCs and accounts the same way every time.
- **Maintenance procedures:** document every step of a server or network maintenance window.
- **Recurring checks:** for example "verify the backups on the 1st of every month". Attach a schedule to a template and tasca starts the process automatically.

## Features

| Area | Capabilities |
|------|--------------|
| **Templates** | Ordered tasks with instructions (including links and commands to copy), conditional steps, and an assignee and due date per step. Input fields for text, numbers, dates and choice lists, required or optional and with a default value. Templates can be copied, exported and imported, and are deactivated instead of deleted. |
| **Processes** | Processes keep the template state they were started with, have an assignee and a due date, take notes per step and are completed task by task. They can require a handover signature, stored with name and time, and are cancelled with a reason when they are no longer needed. Every process has a history of who changed what and a PDF export. The list can be filtered by status, template, person and period, and exported as CSV. |
| **Recurring processes** | Daily, weekly, monthly or yearly schedules per template, with fixed field values per schedule. Missed runs (for example during downtime) are caught up with a single process. |
| **Projects** | Team projects with tasks, custom statuses, due dates, comments and time tracking per task, a time report with CSV export, and projects created from a template. |
| **Notifications** | E-mails about assigned processes, steps and tasks, task comments and a daily digest of due work. Due processes and steps nobody is responsible for go to the team's owner and administrators. Signed team webhooks for process and project events. |
| **Home & search** | Work assigned to you across all teams on the home page, and a global search (Ctrl+K / ⌘K). |
| **Teams** | Multi-team workspaces with owner, administrator and member roles, plus in-app invitations that users accept from their *Invites* page. Owners can hand a team over to another member. |
| **Authentication** | Local accounts, whose users can change their own password, and Active Directory / LDAP (with TLS/SSL), including scheduled directory synchronisation of users. |
| **Administration** | User management with global roles (administrator, operator, user) and password resets, a new owner for teams whose owner is gone, configurable rate limits, and an audit log of security-relevant and administrative events. |
| **REST API** | Versioned REST API (`/api/v1`) with personal API keys, an OpenAPI 3.1 document and generated reference docs. |
| **Internationalisation** | User interface in English and German. |

## Tech stack

| Layer | Technology |
|-------|------------|
| Framework | [Next.js 15](https://nextjs.org) (App Router), [React 19](https://react.dev) |
| API | [tRPC 11](https://trpc.io) (internal), REST + OpenAPI 3.1 (external) |
| Data | [Prisma 6](https://www.prisma.io) with Prisma Migrate, MariaDB / MySQL |
| Auth | [Better Auth](https://www.better-auth.com), Argon2 password hashing, [ldapts](https://github.com/ldapts/ldapts) |
| UI | [Tailwind CSS 4](https://tailwindcss.com), [Radix UI](https://www.radix-ui.com), [next-intl](https://next-intl.dev) |
| Tooling | [Bun](https://bun.sh) (package manager), Node.js 22 (runtime), Vitest, ESLint, Prettier |
| Delivery | Multi-arch Docker image (`linux/amd64`, `linux/arm64`) on GitHub Container Registry |

## Quick start (Docker)

The recommended way to run tasca is the published container image together with MariaDB via Docker Compose.

**Prerequisites:** Docker Engine with the Compose plugin.

```bash
git clone https://github.com/jqnn/tasca
cd tasca
cp .env.example .env
```

Set at least the following values in `.env`:

```bash
AUTH_SECRET="$(openssl rand -base64 32)"
MARIADB_PASSWORD="$(openssl rand -hex 24)"
AUTH_URL="https://tasca.example.com"   # recommended in production
```

Start the stack:

```bash
docker compose up -d
```

tasca is now available on port `3000`. Open it in the browser and create the first administrator on the setup page (see [First start and setup](#first-start-and-setup)).

Available image tags on `ghcr.io/jqnn/tasca`:

| Tag | Source |
|-----|--------|
| `latest` | `main` branch |
| `development` | `development` branch |
| `sha-<short>` | Individual commit |

## Configuration

tasca is configured through environment variables. When running from source, put them in a `.env` file in the project root; [`.env.example`](.env.example) documents every variable.

| Variable | Required | Default | Description |
|----------|:--------:|---------|-------------|
| `AUTH_SECRET` | Yes | – | Key used to sign session cookies. Generate with `openssl rand -base64 32`. |
| `DATABASE_URL` | Yes | – | Database connection URL, e.g. `mysql://user:password@host:3306/tasca`. URL-encode special characters in the password. Built automatically by `docker-compose.yml`. |
| `MARIADB_PASSWORD` | Compose only | – | Password of the MariaDB user in `docker-compose.yml`; `DATABASE_URL` is derived from it. Use a URL-safe value such as `openssl rand -hex 24`. |
| `AUTH_URL` | No | from request | Public base URL of tasca. Recommended in production. `NEXTAUTH_URL` is accepted as a legacy alias. |
| `AUTH_TRUST_HOST` | No | `true` | Trust `X-Forwarded-*` headers from a reverse proxy. Set to `false` if tasca is reachable without a proxy that overwrites them. |
| `TZ` | No | `UTC` | Server time zone. Recurring processes start shortly after midnight in this zone, e.g. `Europe/Berlin`. |
| `SMTP_HOST` | No | – | SMTP server for e-mail notifications. E-mails are only sent when `SMTP_HOST` and `SMTP_FROM` are set; links in them need `AUTH_URL`. |
| `SMTP_PORT` | No | `465` / `587` | Port of the SMTP server: 465 with `SMTP_SECURE=true`, otherwise 587. |
| `SMTP_SECURE` | No | `false` | `true` for implicit TLS (usually port 465); otherwise STARTTLS is used when the server offers it. |
| `SMTP_USER` / `SMTP_PASSWORD` | No | – | Login at the SMTP server, if it needs one. |
| `SMTP_FROM` | No | – | Sender of the e-mails, e.g. `tasca <tasca@example.com>`. |
| `SKIP_MIGRATIONS` | No | `false` | Skip applying pending migrations on start, e.g. when migrating out of band. |
| `DB_WAIT_RETRIES` | No | `30` | Number of attempts (2 seconds apart) to reach the database on start. |
| `DEMO` | No | `false` | Enables [demo mode](#demo-mode). **Replaces all data with sample data on every start and reset.** Public demo instances only. |
| `ADMIN_PASSWORD` | No | – | Password of the `admin` account. Demo mode only. |
| `DEMO_PASSWORD` | No | – | Password of the `demo` account. Demo mode only. |
| `DEMO_RESET_INTERVAL` | No | – | Minutes between automatic resets of the demo data; `0` resets only on start. Demo mode only. |
| `DEMO_LOCALE` | No | – | Language of the sample data: `en-US` or `de-DE`. Demo mode only. |

Runtime settings such as rate limits and directory synchronisation are managed in the application under **Settings** and do not require a restart.

## Deployment

### First start and setup

On a fresh installation, tasca redirects every request to the setup page (`/setup`) until the first user exists. There you create the initial administrator (user name, display name, email and password) and are signed in immediately. Afterwards the setup page is no longer reachable.

> [!IMPORTANT]
> Until setup is complete, anyone who can reach the instance can claim the administrator account. Complete the setup immediately after the first start, or keep the instance unreachable until you have.

If the database was not ready during start-up, the setup page explains why and offers **Try again**, which reruns the migrations. Demo instances have no setup page; their `admin` and `demo` accounts are created on start.

### Database migrations

The schema is managed with **Prisma Migrate** ([`prisma/migrations`](prisma/migrations)). On every start, both in the container and with `bun run start` / `bun run dev`, the server:

1. waits for the database (`DB_WAIT_RETRIES`),
2. applies pending migrations (equivalent to `prisma migrate deploy`, never drops data),
3. and only then serves requests.

tasca only initialises an empty database or one it already manages. If this step fails (database unreachable, foreign tables, a failed migration), the server still starts, logs the reason and shows it on the setup page. The production image does not contain the Prisma CLI.

| Command | Purpose |
|---------|---------|
| `bun run db:migrate` | Apply pending migrations manually (`prisma migrate deploy`), e.g. combined with `SKIP_MIGRATIONS=true`. |
| `bun run db:generate` | Create a new migration after changing `prisma/schema.prisma` (`prisma migrate dev`). Development only. |
| `bun run db:push` | Sync the schema without a migration (`prisma db push`). **Development only**; never use it against a production database. Start the dev server with `SKIP_MIGRATIONS=true` afterwards. |
| `bun run db:studio` | Open Prisma Studio. |

### Reverse proxy and rate limiting

tasca limits failed sign-ins per user name and client IP, as well as requests per minute to the web interface and the REST API (per user, per API key, or per client IP for anonymous requests). Limits are adjustable under **Settings → Rate limits** and are held in memory per instance.

> [!WARNING]
> The client IP is read from `X-Forwarded-For` / `X-Real-IP`. Always run tasca behind a reverse proxy that **overwrites** these headers. Otherwise clients can spoof them and bypass the limits.

## Upgrading an existing installation

Older tasca images created the schema with `prisma db push --accept-data-loss` on every start. Current images use migrations instead. To upgrade an installation that predates migrations:

1. **Back up the database**, for example:

   ```bash
   docker exec mariadb mariadb-dump -u tasca -p tasca > tasca.sql
   ```

2. **Update `.env` and `docker-compose.yml`.** The compose file no longer ships default secrets, so `AUTH_SECRET` and `MARIADB_PASSWORD` must be set in `.env`. `MARIADB_PASSWORD` must match the password the existing database volume was initialised with (the former default was `passwort`; change it afterwards with `ALTER USER`).

3. **Check for duplicate rows** that would block the new unique constraints:

   ```sql
   SELECT instanceId, fieldId, COUNT(*) AS n FROM InstanceField GROUP BY instanceId, fieldId HAVING n > 1;
   SELECT instanceId, taskId,  COUNT(*) AS n FROM InstanceTask  GROUP BY instanceId, taskId  HAVING n > 1;
   ```

   If rows are returned, review them and keep one row per pair, for example the newest:

   ```sql
   DELETE a FROM InstanceField a JOIN InstanceField b ON a.instanceId = b.instanceId AND a.fieldId = b.fieldId AND a.id < b.id;
   DELETE a FROM InstanceTask  a JOIN InstanceTask  b ON a.instanceId = b.instanceId AND a.taskId  = b.taskId  AND a.id < b.id;
   ```

4. **Pull and start the new image.** On first start, tasca detects the missing migration history, marks the baseline migration `0_init` as applied once and then applies all pending migrations. Existing users are kept, so no setup page is shown. `ADMIN_PASSWORD` is now only used in demo mode and no longer resets the `admin` password.

### Troubleshooting

<details>
<summary><strong>Migration <code>…_updated_at_and_constraints</code> failed with "Subquery returns more than 1 row"</strong></summary>

Duplicate rows exist (see step 3); nothing was changed. Remove the duplicates, mark the migration as rolled back and restart the container:

```sql
UPDATE _prisma_migrations SET rolled_back_at = CURRENT_TIMESTAMP(3)
WHERE migration_name = '20261211000000_updated_at_and_constraints' AND finished_at IS NULL;
```

The same procedure applies to any other failed migration named in the log; revert any changes it already made first. From a source checkout, `bunx prisma migrate resolve --rolled-back <name>` does the same.

</details>

<details>
<summary><strong>"The database has no migration history and does not match the baseline schema"</strong></summary>

The database was created by a very old tasca version. Start the last image without migrations once so it syncs the schema, then upgrade again.

</details>

<details>
<summary><strong>Running without Docker</strong></summary>

`bun run start` (or `bun run dev`) applies migrations the same way as the container.

</details>

## REST API

Users create personal **API keys** in the user menu under **API keys** and use them to automate tasca from scripts and other tools. A key acts as the user who created it, with that user's current permissions, and can be revoked at any time.

```bash
curl -X POST "https://tasca.example.com/api/v1/projects/12/tasks" \
  -H "Authorization: Bearer $TASCA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"title": "Order moving boxes", "dueDate": "2027-02-15"}'
```

Documentation is available in three forms:

- **Reference:** [docs/API.md](docs/API.md) (German: [docs/API.de.md](docs/API.de.md)), generated with `bun run docs:api`.
- **In the app:** **API keys → API documentation**, with the URLs of your instance.
- **OpenAPI 3.1:** `/api/v1/openapi.json` (German descriptions with `?lang=de`), ready for Postman, Insomnia or client generators.

## Demo mode

A public demo is available at **[tasca.alytic.de](https://tasca.alytic.de)**:

| Account | User name | Password |
|---------|-----------|----------|
| Administrator | `admin` | `admin1234` |
| User | `demo` | `demo1234` |

Setting `DEMO=true` turns any instance into such a demo:

- **Sample data:** three teams with templates, schedules, open, completed and cancelled processes (including a signed handover), projects, members and pending invitations, plus the `admin` and `demo` accounts and three sample colleagues who cannot sign in. The language follows `DEMO_LOCALE`.
- **Automatic reset:** all data is replaced on every start and every `DEMO_RESET_INTERVAL` minutes, aligned to the clock (e.g. every full hour). The `admin` and `demo` accounts and the sample teams keep their IDs, so visitors stay signed in.
- **One-click sign-in:** the login page lists the demo accounts with their passwords, and the sidebar shows a countdown to the next reset.
- **Protection:** the `admin` and `demo` accounts cannot be deleted or have their role, e-mail address or password changed, and AD/LDAP connections cannot be added (they would let visitors make the server connect to arbitrary hosts).

> [!CAUTION]
> Never enable demo mode on an instance that holds real data.

## Development

**Prerequisites:** [Bun](https://bun.sh) 1.3+, Node.js 22+ and a MariaDB or MySQL database.

```bash
git clone https://github.com/jqnn/tasca
cd tasca
bun install            # also runs `prisma generate`
cp .env.example .env   # set AUTH_SECRET and DATABASE_URL
bun run dev            # http://localhost:3000, applies migrations on start
```

| Script | Description |
|--------|-------------|
| `bun run dev` | Start the development server (Turbopack). |
| `bun run build` | Create a production build. |
| `bun run start` | Serve the production build. |
| `bun run test` | Run the test suite with Vitest. Use this rather than `bun test`, which invokes Bun's own runner. |
| `bun run test:watch` | Run Vitest in watch mode. |
| `bun run typecheck` | Type-check with `tsc --noEmit`. |
| `bun run lint` / `lint:fix` | Lint with ESLint. |
| `bun run format:check` / `format` | Check or apply Prettier formatting. |
| `bun run check` | Lint and type-check in one step. |
| `bun run docs:api` | Regenerate `docs/API.md` and `docs/API.de.md` from the OpenAPI definition. |

### Continuous integration

Every pull request and every push to `main` and `development` runs [CI](.github/workflows/ci.yaml): type-check, lint, Prettier (non-blocking), tests, a production build and a vulnerability scan of the Docker image. CodeQL analyses the code, and Dependabot keeps dependencies up to date. The [Docker build](.github/workflows/build.yaml) builds the image natively for `amd64` and `arm64` and publishes it to GHCR on pushes to `main` and `development`.

## Project structure

```text
.
├── docs/                  # Generated REST API reference (EN/DE)
├── i18n/                  # next-intl locale configuration
├── prisma/
│   ├── schema.prisma      # Data model
│   └── migrations/        # Prisma Migrate history
├── public/                # Static assets
├── scripts/               # Locale checks, API docs generator
└── src/
    ├── app/               # Next.js routes (dashboard, setup, API endpoints)
    ├── components/        # UI components
    ├── lib/               # Shared, framework-agnostic logic and validators
    ├── messages/          # Translations (en-US, de-DE)
    ├── server/            # Server-only code: auth, tRPC routers, REST API,
    │                      # setup & migrations, scheduling, demo mode
    └── trpc/              # tRPC client setup
```

## Contributing

Contributions are welcome. Please:

1. Open an issue first for larger changes so the approach can be discussed.
2. Branch off `main` and keep pull requests focused on one change.
3. Add a migration with `bun run db:generate` for every schema change; never edit applied migrations.
4. Add translations for both `en-US` and `de-DE` when changing user-facing text; `bunx tsx scripts/check-locales.ts` verifies that both locales define the same keys.
5. Make sure `bun run check` and `bun run test` pass before opening a pull request.

## Security

Please **do not** report security vulnerabilities through public GitHub issues. [SECURITY.md](SECURITY.md) describes how to report them privately and what to expect.

## License

tasca is released under the [MIT License](LICENSE).
