# HunarLoop

**Sarvam Year-End Hackathon · Track 04 · Learn a New Skill**

HunarLoop helps learners across India practise a skill in short, interactive steps. Listen to an explanation in your own language, predict what a program will do or talk to a simulated customer, then use feedback to try again.

[Learning paths](#learning-paths) · [Run locally](#run-locally) · [LoopCredits](#loopcredits) · [Administration](#administration) · [Privacy and hosting](#privacy-and-hosting)

> **Local development build.** The server listens on loopback and [API requests](src/server/local-request.ts) must come from the local app. Public hosting requires a production configuration and separate checks.

## Learning paths

Each path has **six lessons and 24 activities**. Beginner, Intermediate and Advanced each contain eight activities, including a podcast with an optional audio track and a final challenge.

| Skill | Practice options | What you practise |
| --- | --- | --- |
| Algorithms and data structures | C, C++, Java, Python | Trace arrays, debug code, predict output, search sorted data and work with sliding windows. |
| AI and machine learning | Python | Split a dataset, make predictions and compare accuracy, precision and recall. |
| Communication skills | English | Give updates, clarify requests, handle a refund call, disagree respectfully and hand over work. |
| Sales | All ten spoken language options | Discover needs, respond to price objections, close a sale, follow up and retain customers. |

The [interface](src/lib/languages.ts) supports **English, Hinglish, Bengali, Tamil, Telugu, Marathi, Hindi, Gujarati, Kannada and Malayalam**. Technical paths keep your programming language separate from the podcast language. Sales starts in your selected practice language. Communication stays in English.

- **My path** resumes at the current activity. Use the information button beside a skill for its guide. Progress is saved separately for each skill and practice language.
- **Practice** combines short explanations, quizzes, matching, ordering and hands-on tasks. Coding activities use calculated previews without running arbitrary code.
- **Progress** awards 10 XP for a newly completed activity and 30 bonus XP plus a badge for a completed milestone. Review mistakes and retry earlier activities. Streaks follow India Standard Time.
- **My profile** sits beside My path. Edit your name, background and learning goal, copy your Account ID beneath the fixed registered email, or log out.

### Podcasts and voice practice

Parthi and Sayan discuss a worked example in each podcast. Read the transcript for free or select **Play**. Algorithms, AI & ML and Sales generate missing audio on demand in the chosen language. Communication includes bundled English audio. If generation is unavailable, the selected transcript remains readable.

The server reuses recordings across accounts that share the same storage. It caches authored clips by content, language and [voice](src/server/voices.ts), then reuses the assembled episode. Personal replies stay out of the shared cache.

Communication and Sales offer three-turn calls. Select **Start call** and allow microphone access. The partner speaks first, listens for the end of your answer and responds to what you said. Each spoken reply can last up to 20 seconds. The same partner stays for the whole call. Parthi leads milestones one and three, and Sayan leads milestone two.

The **Readiness Gap Report** shows evidence from your answers, missed points, suggested wording and a comparison with the previous attempt. The 100 points cover clarity (15), grammar (10), empathy (15), problem-solving (20), relevance (15) and task accuracy (25). The report assesses transcripts without rating pronunciation.

The optional **Grand Interview** unlocks after completing all 24 activities, including any previously skipped steps. Each of the four paths has six questions, two per milestone, with up to 30 seconds per answer. The interview scores task completion, reasoning and clarity separately from the three-turn call rubric.

### Help and support

Open **Help & Support** from My profile or **Contact us** on the landing page. Some lesson, podcast and voice errors also offer a direct way to report the issue.

The text-only support system covers all four paths and ten interface languages. Reports include a category, a description of up to 1,500 characters and relevant lesson or error context when available. Keep passwords, keys and personal details out of the description. There are no file or image uploads.

**My Reports** shows the reporter's own tickets, status and admin replies. Guests can return to Contact us while signed out in the same browser for up to 30 days, provided the support cookie is still present. Replies appear in the app. The **Support inbox** lets admins filter by category or status, reply, and mark a report Open, In progress or Resolved.

## Run locally

Use Node.js 24.x and npm. Run the following commands from the repository root.

```sh
npm ci
npm run dev
```

Open [HunarLoop](http://127.0.0.1:3000). Use a test email and a unique password. Local accounts have no email verification or password recovery. Built-in exercises, guided examples, transcripts and bundled recordings work without an API key.

For direct practice, open the [refund callback](http://127.0.0.1:3000/practice), [English Communication](http://127.0.0.1:3000/practice/communication) or [Bengali Sales](http://127.0.0.1:3000/practice/sales). Guests can use guided examples. Live evaluation requires a signed-in account, sufficient credits and an enabled server budget.

## LoopCredits

XP measures progress. LoopCredits pay for individual evaluations. A new account receives **20 free credits once**. Open the balance beside XP to see the wallet and history. Learners can request up to 10 additional credits in total. Requests expire after 24 hours and require admin approval. There are no payments or daily refills.

| Activity | Credits needed to start | Learner charge |
| --- | ---: | --- |
| Exercises, guided practice, transcripts and podcast playback | 0 | Free |
| Custom refund callback | 1 | 1 per successful evaluation |
| Three-turn call | 3 | 1 per successfully evaluated answer |
| Grand Interview | 6 | 1 per successfully evaluated answer |

**Skip for free** advances past eligible activities without awarding a score, XP or completion. Return later to earn the rewards. Replays and failed evaluations are free. Ending a call early keeps charges for answers already evaluated. Provider usage, including new podcast generation, counts against the shared daily limit even when the learner pays no credits.

## Administration

1. Sign in and copy the Account ID from **My profile**. No account is an admin by default.
2. If `.env.local` does not exist, copy [`.env.example`](.env.example) to `.env.local`. Set `HUNARLOOP_ADMIN_ID` to the copied ID. To use live services, add `SARVAM_API_KEY` to the same private file. Keep both values server-side.
3. Restart the local app. The configured account gets an **Admin** badge and a dashboard shortcut in My profile. Open the [dashboard](http://127.0.0.1:3000/admin) to review usage, manage accounts and handle credit requests.
4. Paid calls start **paused with a ₹0 daily limit** on a fresh installation. Set a rupee limit and choose **Save and enable** only when ready to spend. **Stop new paid requests** blocks new paid work. Requests already sent can finish.

Admins can test any activity or interview without advancing past unfinished steps. They can claim 1–10 credits at a time without approval and grant a separate one-time judge allowance of 30 credits. Admin activity appears in usage history and shares the same spending limit.

The dashboard tracks credit history, cache savings and estimated daily and monthly provider spend by feature. The server reserves estimated costs before requests. Figures use India time and exclude GST. Compare [metering rates](src/server/meter.ts) with [Sarvam pricing](https://docs.sarvam.ai/api/getting-started/pricing) and use provider billing for actual costs.

### Sarvam products

| Product | Role |
| --- | --- |
| Saaras v4 | Transcribes spoken answers, including code-mixed Hinglish. |
| Sarvam 105B Conversations | Generates contextual dialogue and checks answers against scenario requirements. |
| Sarvam Prism | Independently checks what the learner promised in the refund callback. |
| Bulbul v4 Flash | Voices podcast hosts, opening prompts and spoken replies. |

## Privacy and hosting

HunarLoop uses Next.js, React, TypeScript and local SQLite databases. Data defaults to `%LOCALAPPDATA%\HunarLoop` on Windows or `~/.local/share/HunarLoop` elsewhere. Set `HUNARLOOP_DATA_DIR` to choose a private, persistent directory outside the repository and public web root.

- Protect accounts, session digests, progress, credits, support reports and backups. Keep the databases together when restoring. Preserve the `podcasts` directory to reuse generated audio.
- Live features send speech and answer text to Sarvam for processing. Use fictional examples. The app does not save microphone recordings to disk. Short-lived call state is held in server memory.
- Keep local environment files, databases, logs, recordings and private exports out of Git. Files under `public/` are accessible to visitors.

### Hosting boundary

The default npm scripts bind to loopback. Keep development private. The hosted configuration supports **pre-approved accounts only**. This repository does not include email verification, password recovery or an open public registration service. Keep signup closed on an internet-facing instance. These settings do not provision hosting.

1. Use one long-running Node.js 24 process with a private persistent volume. Pre-create a dedicated absolute `HUNARLOOP_DATA_DIR` outside the app directory and any web root. On Linux use the service account as owner, mode `0700` and a restrictive umask such as `0077`. On Windows restrict the folder ACL to the service account and authorized operators. Secure the backups, prevent public file access and test restores. Ephemeral hosts and multiple stateless replicas cannot reliably preserve SQLite, request limits or active calls.
2. Before exposing any traffic, provision accounts privately on loopback with the intended database. Independently verify each person's identity and control of the account. Copy their opaque Account ID from My profile. Set `HUNARLOOP_VERIFIED_IDS` to a comma-separated list of these 32-character lowercase hexadecimal IDs. An absent or malformed list admits nobody. Include the admin's ID here and set `HUNARLOOP_ADMIN_ID` separately. Remove access by blocking the account or updating the list and restarting. Granting credits never grants access. An internet-facing self-service signup flow will need a verified identity provider and separate abuse controls.
3. Set `HUNARLOOP_ORIGIN` to exactly one canonical origin such as `https://learn.example.org` without credentials, path, trailing slash, query or fragment. Generate a fresh 32-byte random secret encoded as 64 lowercase hex characters. Set it as `HUNARLOOP_PROXY_SECRET` only on the reverse proxy and app server. Store secrets in the host's protected configuration. Leave the hosted settings entirely unset for local development.
4. Terminate TLS on a trusted reverse proxy, redirect HTTP, restrict the upstream to that proxy and reject other hostnames. Strip client-supplied forwarding and `X-HunarLoop-*` headers. On each upstream request overwrite `Host` with the configured host including any nondefault port, `X-Forwarded-Proto` with `https`, `X-HunarLoop-Proxy` with the secret, and `X-HunarLoop-Client` with the canonical client IP determined by the trusted edge. Omit `Forwarded`. If set, `X-Forwarded-Host` must exactly match `Host`. Preserve the browser's Origin and Fetch Metadata headers. Never log the secret, cookies, request bodies, learner speech or transcripts.
5. Set edge connection, per-client rate and upload time limits. Buffer uploads with a validated Content-Length, reject compressed bodies and cap requests at 2,101,248 bytes. The app enforces stricter per-route byte limits and per-client windows for hosted traffic. Serve dynamic pages and APIs without shared caching. Preserve Set-Cookie, CSP and security headers. See the Next.js guides on [self-hosting](https://nextjs.org/docs/app/guides/self-hosting) and [content security policy](https://nextjs.org/docs/app/guides/content-security-policy).
6. Build with `npm run build` and run the production app behind the private proxy. Before opening access, test HTTPS and denied direct requests, sign-in, guest reports, admin isolation, CSP, audio and microphone access, durable storage and backup recovery on the actual host. Keep provider access disabled until account approvals, abuse controls and the daily spending limit have been checked. Separate production from developer keys, sessions, reports and test data.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm audit --package-lock-only --ignore-scripts
npm run build
npm run test:e2e
```

The browser suite starts an isolated production server on port 3137 and uses mocked provider responses and synthetic audio. On Windows it uses installed Chrome. Elsewhere install Playwright Chromium or set `PLAYWRIGHT_CHANNEL` to an installed browser channel.

**Made with ❤️ for Sarvam Year-End Hackathon.**
