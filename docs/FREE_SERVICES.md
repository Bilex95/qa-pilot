# Free services register (REQ-215, D-100)

Rule (product owner): every service, host, AI provider and tool needs no payment card. Nothing in the code needs a paid account to run locally, in CI or on the demo. If a free tier changes and a service would need a card, work on it stops, the owner is told and a free alternative below is used. Bring your own key (BYOK) AI keys are the user's own billing only; QA Pilot never pays for or proxies a key.

Limits change. Each row says when it was last checked and where to look. Every stage review re checks this list, and `scripts/check-free-only.sh` (run in CI) fails when a dependency or import names a paid SDK (stripe, sendgrid, twilio, braintree, mailgun, postmark, paddle, lemonsqueezy, razorpay, adyen, paypal).

| Service | Used for | Free tier facts | Card needed | Free alternative | Checked |
|---|---|---|---|---|---|
| Google Gemini API (AI Studio free tier) | Default live AI provider, model `gemini-3.5-flash-lite` | Free requests with per minute and per day limits; Google may use free tier data, so seed and demo data only | No | Groq, OpenRouter free models, or the mock provider | 27 Nov 2026 (`docs/reviews/LIVE_AI_SMOKE.md`) |
| Groq (OpenAI compatible) | Fallback AI provider, model `qwen/qwen3.8-27b` | Measured 27 Nov 2026: 8,000 tokens per minute and 1,000 requests per day per model; a 429 is retried once (D-088) | No | Gemini, OpenRouter, mock | 27 Nov 2026 |
| OpenRouter | Optional OpenAI compatible provider (`google/gemma-4-31b-it:free`, to be verified by the owner) | Free models only, rate limited, list changes often | No for `:free` models | Gemini, Groq | Not run |
| Anthropic and OpenAI | Optional provider with the customer's own key | No free API tier; used only through a customer's own key, billed to them | Customer's own | Any free provider above | n/a |
| Mock AI provider | Tests, CI, offline work | Built in, no network | No | n/a | n/a |
| GitHub (public repository, Actions, Dependabot, secret scanning) | Source, CI | Free for a public repository | No | Any other Git host | 25 Nov 2026 (D-073) |
| GitHub App (integration, Stage 11A) | Issue and pull request links | Creating and installing an app is free; API rate limits apply | No | Webhook and API key import | Planned |
| Slack app (integration, Stage 11A) | Notifications | Creating an app in a free workspace is free; message and history limits of the free plan apply | No | Outgoing webhooks | Planned |
| Mailpit | Local email capture for development and tests | Open source, runs in Docker, no account | No | none needed | n/a |
| Customer SMTP | Optional email | Optional; the customer's own server and billing; none by default | Customer's own | Notifications in the app only | n/a |
| WeasyPrint | PDF reports (D-098) | Open source library in the backend image | No | Chromium from the Playwright stack | n/a |
| PostgreSQL 16, Next.js, FastAPI, Docker Compose | Stack | Open source | No | n/a | n/a |
| Hosting for the demo (Stage 11B, I-93) | Demo site | Chosen from a research note of current free limits (sleep after idle, storage, database expiry, card requirement); no account is created before the owner approves; the host's own backup limits are written in I-94 | Must be No | A second free host from the same note | Stage 11B |
| Domain name | Demo address | The host's free subdomain; a custom domain would cost money and is not planned | n/a | Host subdomain | n/a |
| Billing and pricing page | Plans (D-092) | Waitlist only, no payment provider | n/a | n/a | n/a |
| Monitoring and error tracking | Health | Health endpoints and logs only, no paid monitoring | n/a | n/a | n/a |

## How this is enforced

* `scripts/check-free-only.sh` runs in the Secret scan job of `.github/workflows/ci.yml` and fails on a paid SDK in `backend/requirements*.txt`, `backend/pyproject.toml`, `frontend/package.json`, `e2e/package.json` or an import in the code.
* CI makes no live third party call: AI runs on the mock provider (D-086), integrations use recorded fixtures (D-099).
* Anything that would cost money is stopped and reported before use.
