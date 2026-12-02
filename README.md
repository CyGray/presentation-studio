# Presentation Studio

A self-hosted, local-first presentation workspace for live talks, collaborative rehearsals and question-and-answer sessions. Control one synchronized deck from a presenter console or paired mobile remotes, while keeping speaker scripts and team messages away from the audience display.

## Features

| Feature | Description |
| --- | --- |
| Studio | Browse slides, prepare a presentation, edit content and review revisions. |
| Audience display | Reveal.js playback, fullscreen mode, blackout and synchronized animation cues. |
| Presenter and remote | Current and next slide previews, private speaker notes for authorized presenters, device pairing, direct jumps and cue controls. |
| Q&A | Search slide titles, content and authorized notes locally. Backup slides remain separate from the main presentation sequence. |
| Team chat | Persistent SQLite message history, live updates, cursor pagination, unread indicators and short in-app previews. |
| Authoring | Schema-validated JSON decks, private scripts, revision-guarded edits, asset imports and review comments. |
| Automation | Command-line and local Model Context Protocol (MCP) interfaces for structured editing. |
| Fallbacks | Local playback, PDF export and a portable Windows host kit. |

## Technology

React 19, TypeScript, Vite, Express 5, Socket.IO, Reveal.js, Node.js 24 SQLite, AJV and Playwright. Fonts are provided by npm dependencies. The repository contains a synthetic example only. No real presentations, production credentials or conversation records are bundled.

## Quick start

Requirements: Node.js 24 or newer, npm and a modern browser. Chromium is required for browser tests and PDF export.

```sh
git clone https://github.com/CyGray/presentation-studio.git
cd presentation-studio
npm ci
npm run setup
npm run validate
npm run build
npm start
```

Open http://127.0.0.1:4173/studio. Setup copies a four-slide synthetic fixture to the ignored `deck/` directory without overwriting existing content. The server generates a local host key in `.studio/owner.key` when no key is supplied. Use that key in the host login form; keep it private.

Open `/session` as the host to create an expiring, single-use pairing invitation. A presenter can access the private script; a controller can navigate slides and use team chat without reading notes. Open `/display` on the projector and `/remote` on a paired phone.

## Interfaces

| Route | Purpose |
| --- | --- |
| `/studio` | Slide library, preview and preparation |
| `/presenter` | Private presentation console |
| `/remote` | Mobile navigation, Q&A search and team chat |
| `/display` | Audience display |
| `/script` | Private speaker script |
| `/session` | Pairing and revocation, host only |
| `/draft` and `/review` | Structured authoring and revision history, host only |
| `/export` | Print-ready slide pages |
| `/offline` | Standalone local playback where permitted |

## Configure a deployment

The app reads environment variables, not a committed dotenv file. Copy `.env.example` to a private file and load it with your shell or service manager. Use a separate working deck and data directory for every deployment.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | 4173 | HTTP port |
| `STUDIO_BIND` | 127.0.0.1 | Listen address |
| `STUDIO_DECK_DIR` | deck | Working slide bundle |
| `STUDIO_DATA_DIR` | .studio | Durable state and credentials |
| `STUDIO_OWNER_KEY` | Generated locally | Host login secret, at least 32 characters |
| `STUDIO_PUBLIC_ORIGIN` | Unset | Exact external HTTPS origin behind a trusted proxy |
| `STUDIO_TLS_CERT`, `STUDIO_TLS_KEY` | Unset | Optional local TLS certificate and key |
| `STUDIO_DEV` | 0 | Enable local development preview |

For an internet-facing installation, keep the origin on loopback behind a TLS-terminating reverse proxy that forwards WebSocket upgrades. Configure the exact external HTTPS origin, use a dedicated OS account, restrict access to the data directory, and configure backups and service supervision. Do not expose raw HTTP or the owner key. Private-LAN HTTP is available only through an explicit insecure opt-in and is intended for non-sensitive isolated demos.

The sample deck is intentionally public for local demonstration. For confidential content, set `"access": "team"` in the initial deck JSON before the first server start, using a fresh data directory. Changing the deck identity or access policy of an existing runtime through authoring is rejected. Never assume an unprotected public demo is appropriate for private material.

### Optional Google sign-in

Host-key login and device pairing work without Google. To enable Google sign-in, configure your own Firebase project, enable the Google provider and authorize your actual hostname. Place a private `google-auth.json` in the runtime data directory with this shape:

```json
{
  "firebase": {
    "projectId": "your-project",
    "apiKey": "your-public-firebase-web-api-key",
    "authDomain": "your-project.firebaseapp.com"
  },
  "ownerEmails": ["owner@example.com"]
}
```

Provide the official Firebase 10.14.1 browser compatibility distributions locally. These third-party files are intentionally not committed:

```sh
mkdir -p public/vendor
curl -fL https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js -o public/vendor/firebase-app-compat.js
curl -fL https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js -o public/vendor/firebase-auth-compat.js
npm run build
```

Use HTTPS and verify the real sign-in flow before relying on it. Google sign-in is optional; no Firebase account or credentials are included.

## Decks and editing

A deck is a JSON document containing its identity, title and slide array. Each slide has a stable ID, layout, title, section and layout-specific fields. Speaker notes are stored separately and keyed by slide ID. The setup example in `tests/fixtures/prototype/` demonstrates the schema. The supported layouts are defined in `shared/types.ts` and validated by `shared/deck.ts`.

After the first saved edit, `deck/draft.json` is the atomic working bundle. Use the editor or version-guarded CLI rather than overwriting that file from a stale copy. The server checks for valid edits and broadcasts the new revision automatically. Immutable snapshots remain available for recovery. All private content belongs in ignored local directories.

```sh
npm run validate
node live-edit/cli.ts list
node live-edit/cli.ts get roadmap
npm run mcp
```

The separate live-edit MCP interface is documented in [live-edit/README.md](live-edit/README.md). MCP servers are trusted local authoring interfaces, not unauthenticated network services.

## Persistence and security

SQLite stores presentation state, paired credentials, review threads and chat messages. The current deck and immutable snapshots are persisted on disk. Chat pages contain up to 40 messages, fetched on demand. Read cursors are stored in the browser per deck and credential. Messages are retained until the operator performs an authorized retention or deletion procedure. Chat is private to authenticated session members, but is not end-to-end encrypted; a server operator can access stored data.

Owner and presenter notes are protected from controller and anonymous requests. Navigation commands use state and deck revisions, reject stale operations and deduplicate command IDs. Authenticated chat uses server-assigned sender information, text length limits, rate limiting and duplicate-send protection. Public audience playback does not expose chat or private scripts.

Back up the entire private data directory and working deck, including SQLite databases using a consistent backup or a stopped server. Never place that backup in Git. Treat the portable Windows kit as private because it may contain scripts. Do not use this application to store sensitive participant, medical or financial records.

## Development and verification

```sh
npm run build
npm test
npx playwright install --with-deps chromium
npm run test:browser
```

Browser specifications run in separate disposable runtimes to avoid leaking mutable session state across tests. Run one specification with `npm run test:browser -- tests/browser/team-chat.spec.ts`. The CI workflow validates the synthetic deck, builds the app and runs automated tests.

```sh
# With the local server running:
npm run export:pdf -- ./presentation.pdf
# Build a private portable Windows kit from a prepared local release:
python3 tools/windows-kit.py
```

PDF export requires browser support and an authorized host for team decks. The Windows kit requires Python, npm and a network connection to obtain the checksum-verified runtime. Configure `STUDIO_DATA_DIR` to point to the actual runtime when building it.

## Deployment limitations

This is a self-hosted single-instance application, not a managed multi-tenant service. The operator is responsible for TLS, backups, software updates, access review, retention and venue rehearsal. The public source distribution uses generic templates rather than bespoke private presentation artwork and compositions. Automated browser tests are not a substitute for testing your actual phones, projection equipment and network. Browser-only offline playback cannot synchronize multiple devices, and team decks are excluded from the public offline cache.

## Repository status

The source is publicly viewable. No additional open-source license has been selected for the project. Third-party packages remain subject to their respective licenses.
