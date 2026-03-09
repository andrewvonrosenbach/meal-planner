# Claude Instructions — meal-planner (Weekly Feast)

## Autonomy
Work autonomously. Don't ask for confirmation on file edits, bash commands, running servers, git commits, or installing packages. Only pause for:
- Genuine feature/design decisions with no clear right answer
- Pushing to GitHub or other irreversible external actions
- Anything that costs money or touches external APIs beyond what's already in use

## Stack
- Frontend: React 18 via CDN (no build step), vanilla CSS, JSX via Babel standalone
- Backend: Vercel serverless functions in `/api`
- Storage: Redis via `ioredis` — connection via `process.env.REDIS_URL`
- Auth: shared password via `process.env.APP_PASSWORD`
- AI: Claude API via `process.env.CLAUDE_API_KEY`
- Deploy target: Vercel

## Rules
- Never hardcode secrets — always use `process.env.*`
- Never commit `.env`, `.env.local`, `.env*.local`, `meal_planner_redis.json`, or `.claude/`
- No build step — keep it plain HTML/CSS/JS loadable without a bundler
- Don't add dependencies without a clear reason
- Keep Redis key schema consistent: `recipes:*`, `currentWeek:*`

## Project context
Part of a personal app ecosystem. Each app is independently deployable. Friends may clone and run their own instances — code should be clean and self-contained.
