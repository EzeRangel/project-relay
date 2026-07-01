# Tech Stack: Relay

This document details the tech stack used in Project Relay.

## Core Technologies
- **Runtime**: Node.js (v22.13.0)
- **Framework**: Next.js (App Router)
- **Database**: PostgreSQL (Neon Serverless Postgres)
- **ORM**: Drizzle ORM
- **Messaging**: Kapso (WhatsApp Integration Provider)
- **Package Manager**: npm / pnpm (preferred by user for commands)

## Guidelines
- Keep the MVP small and lightweight.
- Decouple database interactions using the Repository Pattern.
- Use explicit ES module imports (no `.ts` extension in imports, resolve via standard module resolution).
