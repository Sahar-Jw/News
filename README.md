# News CMS

Bilingual (Arabic / English) news and content management system.

| Folder | What | Stack |
|---|---|---|
| [`backend/`](backend/README.md) | REST API, permissions, file storage, backups | NestJS 11, TypeORM, PostgreSQL |
| [`frontend/`](frontend/README.md) | public site and admin panel | Next.js 16 (server mode), React 19, Tailwind |

## Run it locally
Needs Node 22+ and PostgreSQL 14+.

```bash
# 1. database + API
cd backend
npm install
cp .env.example .env                  # fill DB_*, JWT_SECRET, SEED_ADMIN_PASSWORD
createdb news
npm run build
psql "$DATABASE_URL" -f sql/schema.postgres.sql && npm run migration:baseline:prod -- all
npm run seed:prod
npm run start:prod                    # http://localhost:3001/api

# 2. website
cd ../frontend
npm install
cp .env.example .env.local
npm run dev                           # http://localhost:3000
```
Sign in at `/ar/login` with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`. For sample content set `SEED_DEMO_DATA=true` (and `DEMO_USERS_PASSWORD`) before seeding.

## Quality checks
Every pull request, and every push to `main` before the Docker images are built, runs `.github/workflows/ci.yml`:

- backend: type check, unit tests, build, the committed `backend/sql/schema.postgres.sql` is current, loads into an empty PostgreSQL and matches the entities, and the API starts and answers on it;
- frontend: type check, unit tests, build.

Run the same locally: `npm run typecheck && npm test && npm run build` in each folder.

## Deploy
`.github/workflows/docker-images.yml` builds and pushes `news-backend` and `news-frontend` to Docker Hub (needs the secrets `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`). Configuration is by environment variables, see `backend/.env.example` and `frontend/.env.example`.

## Repository notes
- `backend/storage/` currently contains site images that were committed early on. They are used to seed a new storage volume or bucket (see "File storage" in the backend README). `scripts/untrack-storage.sh` explains how to move them out of git safely.
- Dependabot opens weekly update pull requests (`.github/dependabot.yml`).
