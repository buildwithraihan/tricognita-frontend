# Contributing to Tricognita

Thanks for your interest in contributing. This document explains how to set up the project locally, what kinds of changes we welcome, and how to send a pull request that will be straightforward to review.

## What this repository is

This repository is the public OSS surface of Tricognita — a multi-tenant cloud security posture management (CSPM) platform. It contains:

- The Next.js dashboard + BFF (this directory).
- Architecture and security documentation in `docs/`.
- Synthetic demo data (`lib/demo-data.ts`) so a local dev experience works without real cloud credentials.

It does **not** contain production operational tactics, deployment internals, or customer data. See `OSS_SAFE.md` for the full public/private boundary.

## Setting up locally

Prerequisites:

- Node.js 20.x or later
- npm (ships with Node)

```bash
git clone <your fork>
cd frontend
npm install
cp .env.example .env.local   # edit the placeholders before running
npm run dev
```

Open `http://localhost:3000`. The dashboard runs against the synthetic demo data; no real cloud connection is required for development.

## What we welcome

- **Bug fixes** to documented behavior.
- **UI / accessibility improvements** that align with the existing design system in `lib/ui/`.
- **Documentation clarifications** in `docs/` (public docs only).
- **Type-safety improvements** that catch real bugs.
- **Performance improvements** with a measurable case.
- **Test additions** for behavior currently untested.

## What we politely decline

- Sweeping rewrites without prior discussion.
- New features without a use case described in the issue.
- Style-only refactors (whitespace, import-order) without functional benefit.
- Changes that expand the public OSS surface to cover operational internals (see `OSS_SAFE.md`).

## Pull request process

1. **Open an issue first** for anything non-trivial. We will respond with whether the change fits and what direction to take.
2. **Branch from `main`** with a descriptive name (`fix/incident-empty-state`, `feat/queue-bulk-actions`).
3. **Write small commits** with clear messages. Conventional-commit style (`feat:`, `fix:`, `docs:`) is appreciated but not strictly enforced.
4. **Run the checks** before pushing:
   ```bash
   npx tsc --noEmit
   npm run lint
   npm run build
   ```
   All three must pass.
5. **Open the PR** against `main`. Fill the PR template; it asks the same questions we would.

## Code style

- TypeScript strict mode. No `any`. Use `unknown` and narrow.
- Prefer pure functions where possible.
- No new comments unless the *why* is non-obvious (the code explains the *what*).
- Match the existing patterns in the file you're editing.

## Documentation expectations

- Public docs (`docs/*.md`) are read by customers, prospects, and contributors. Keep them honest, current, and free of internal operational specifics.
- Don't add new docs about internal operational tactics — those belong in the private engineering repository, not this public one.

## Reporting bugs

Use the *Bug report* issue template. Include:

- What you did.
- What you expected.
- What actually happened.
- Browser / OS / Node version.
- A minimal reproducer if possible.

## Reporting security issues

Do **not** open a public issue. See `SECURITY.md`.

## Code of conduct

By participating, you agree to follow `CODE_OF_CONDUCT.md`. The short version: behave professionally, focus on the code, and assume good faith.

## License

Contributions are accepted under the project's MIT license (see `LICENSE`). By submitting a pull request you confirm you have the right to license your contribution under those terms.
