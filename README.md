# Expense splitter

A free, ad-free expense splitter with no daily limits, built for groups that settle up over UPI. Split shared costs with roommates, friends and trips, see who owes whom, and pay back in one tap from any UPI app.

> **Based on [Spliit](https://github.com/spliit-app/spliit)** by Sebastien Castiel and contributors, used under the [MIT License](./LICENSE). This repository started as an unmodified import of Spliit at commit [`f293974`](https://github.com/spliit-app/spliit/tree/f293974bb3f0da063c1ced76a4abeb48eddee1e3). If you want a hosted splitter today, use the official instance at [spliit.app](https://spliit.app) and consider [supporting the project](https://opencollective.com/spliit).

## What this fork adds (planned)

- One-tap UPI settle-up (UPI link on phones, QR code on desktop)
- Add expenses by typing a sentence or scanning a receipt, powered by Claude
- Rupee defaults with Indian number formatting
- Optional email-link sign-in so your groups follow you across devices
- Your balance across all groups on the home screen

The plan, spec and prototype live in the project's Notion and Linear workspaces. Spliit's original README, including self-hosting and configuration notes, is kept in [docs/spliit-upstream-readme.md](./docs/spliit-upstream-readme.md).

## What comes from Spliit

Groups shared by link with no account, uneven splits, categories, search, image attachments, receipt scanning, suggested reimbursements, CSV export, and an installable Progressive Web App.

## Stack

Next.js, TypeScript, Tailwind CSS with shadcn/ui, Prisma on PostgreSQL, tRPC. Hosted on Vercel.

## Run locally

1. Start a PostgreSQL server. `./scripts/start-local-db.sh` starts one in Docker.
2. Copy `.env.example` to `.env`.
3. `npm install` (also applies database migrations and generates the Prisma client).
4. `npm run dev`

## Checks

- `npm run check-types`, `npm run lint`, `npm run check-formatting`, `npm test` run in CI on every pull request.
- `npm run e2e` runs the Playwright suite against the app in Docker.

## License

MIT. See [LICENSE](./LICENSE), which keeps Spliit's original copyright notice.
