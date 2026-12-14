# Tech Stack: Relay

This document details the tech stack used in Project Relay.

## Core Technologies
- **Runtime**: Node.js (v22.13.0)
- **Framework**: Next.js (App Router)
- **Database**: PostgreSQL (Neon Serverless Postgres)
- **ORM**: Drizzle ORM
- **Messaging**: Kapso (WhatsApp Integration Provider)
- **Package Manager**: npm / pnpm (preferred by user for commands)

## Pivot Additions (2026-12-04)

The CoDi payments pivot adds the following technologies. See
`archive/relay_codi_payments_20261204/spec.md` for the full rationale.

- **Payments**: Pey CoDi API (`https://api.pey.mx`). Production only; test
  with $0.01 MXN. Auth via `Authorization: Bearer`.
- **LLM**: Google Gemini with function calling
  (`GEMINI_API_KEY`, `GEMINI_LLM_MODEL`). Budget: ~100 MXN.
- **Scheduling**: Upstash QStash for reminder callbacks (Vercel Hobby cron is
  too limited).
- **Validation**: `zod` for Pey request/response schemas.
- **Deploy**: Vercel (public HTTPS URL required for webhooks and payment links).

The existing Kapso integration runs on the sandbox number for the hackathon:
text and interactive messages only, no templates. It delivers only to phones with an
active sandbox session (the owner's and the client's test phone), within the 24-hour window.

## Guidelines
- Keep the MVP small and lightweight.
- Decouple database interactions using the Repository Pattern.
- Use explicit ES module imports (no `.ts` extension in imports, resolve via standard module resolution).
