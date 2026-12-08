// Runs `prisma migrate deploy` when a database is configured, and skips it
// otherwise. `npm install` runs this as postinstall: on Vercel, an install
// before a database is connected used to fail the whole deployment, and an
// install for a build or a CI job doesn't need one.
import { execSync } from 'node:child_process'

const url =
  process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_PRISMA_URL
if (!url) {
  console.warn(
    '[migrate] POSTGRES_URL_NON_POOLING and POSTGRES_PRISMA_URL are not set: skipping database migrations.',
  )
} else {
  execSync('npx prisma migrate deploy', { stdio: 'inherit' })
}
