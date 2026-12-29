# HunarLoop

**Sarvam Year-End Hackathon · Track 04 · Learn a New Skill**

[Open HunarLoop](https://hunarloop-seven.vercel.app/) · [Try a guided call](https://hunarloop-seven.vercel.app/practice/sales) · [How we use Sarvam](#how-we-use-sarvam) · [Run locally](#run-locally)

<p align="center">
  <a href="https://hunarloop-seven.vercel.app/">
    <img src="./.github/assets/hunarloop-promo.gif" width="100%" alt="Open HunarLoop to explore interactive lessons, live voice practice and milestone rewards">
  </a>
</p>

**Practice real-world skills in 10 Indian languages, plus English and Hinglish.**

Watching a sales tutorial is easy. What do you say when a customer tells you the plan costs too much? HunarLoop lets learners across India practice that moment aloud, see which words helped and try again. The same learning path takes a beginner from a short explanation to a hands-on challenge in coding, machine learning, communication or sales.

[Learning paths](#learning-paths) · [Help and support](#help-and-support) · [LoopCredits](#loopcredits) · [Administration](#administration) · [Hosting](#vercel-and-supabase) · [Checks](#checks)

## Try the live demo

**Without an account or microphone** — Open [Sales](https://hunarloop-seven.vercel.app/practice/sales) or [English Communication](https://hunarloop-seven.vercel.app/practice/communication). Select **Guided practice** and choose three sample replies to see how the conversation changes. The final report shows the evidence behind each score.

**For the live voice experience**

1. [Sign up](https://hunarloop-seven.vercel.app/signup) with an email you control and a unique password. Complete your profile and choose a skill. A new account gets **20 LoopCredits**. The hackathon demo requires no inbox confirmation or payment.
2. In the same browser, open [Sales](https://hunarloop-seven.vercel.app/practice/sales) and choose a practice language before starting. For an English job interview, open [Communication](https://hunarloop-seven.vercel.app/practice/communication). Both shortcuts work without completing earlier lessons.
3. Select **Start call**, allow microphone access and answer three times. Pause at the end of each answer. Try asking about the customer's order volume and budget before recommending a plan. Use fictional details.
4. In the **Readiness Gap Report**, select **Translate feedback** to read the report in another language. Your answers stay in the language you spoke. Use **Show original** to switch back, or retry and compare your scores.

For a shorter challenge, try the [refund callback](https://hunarloop-seven.vercel.app/practice). Can you explain what the bank has actually confirmed? A custom reply costs one LoopCredit. Written samples are free.

Live features depend on the shared daily API budget and provider availability. Guided practice, written lessons and transcripts remain available if the budget runs out.

## How we use Sarvam

| Product | Where to try it | What it does |
| --- | --- | --- |
| [Saaras v4](src/server/roleplay.ts) | Speak during a call or interview | Transcribes the learner's reply, including code-mixed Hinglish. |
| [Sarvam 105B Conversations](src/server/roleplay-grading.ts) | Respond to a follow-up question | Interprets the answer, identifies evidence and writes coaching. HunarLoop applies fixed rubric weights to calculate the score. |
| [Sarvam Prism](src/server/sarvam.ts) | Submit a custom refund reply | Independently checks whether the learner promised a refund, explained the SMS deadline or left the timing unclear. |
| [Bulbul v4 Flash](src/server/podcast-turns.ts) | Play a podcast or start a live call | Voices the two podcast hosts and the conversation partner. Shared lesson audio is generated on demand and reused. |
| [Dictate](src/app/api/account/support/dictate/route.ts) | My profile → Help & Support → Report a problem | Turns a short spoken description into text the learner can edit before sending. |
| [Mayura v1](src/app/api/account/feedback/translate/route.ts) | Translate feedback after a live call, Grand Interview or custom refund evaluation | Translates coaching or a custom customer reply. Built-in translations supply headings, criteria, practice examples and questions. |

The feedback language can differ from the practice language. Expand the conversation to review the questions alongside the original answers. **Show original** restores the exact dialogue. Scores and quoted evidence stay unchanged. Each translation is reused while the report is open. Access to new translations expires after one hour.

Signed-in users can use Dictate and Mayura without spending LoopCredits. The server allows up to six dictation calls and 30 translation calls per account per day in India. A translation between two non-English options goes through English and uses two calls. Both services count toward the shared daily budget and appear in **Spend by feature**.

## Learning paths

Each path has **six lessons and 24 activities**. Beginner, Intermediate and Advanced each contain eight activities, including a podcast with an optional audio track and a final challenge.

| Skill | Practice options | What you practice |
| --- | --- | --- |
| Algorithms and data structures | C, C++, Java, Python | Trace arrays, debug code, predict output, search sorted data and work with sliding windows. |
| AI and machine learning | Python | Split a dataset, make predictions and compare accuracy, precision and recall. |
| Communication skills | English | Give updates, clarify requests, handle a refund call, disagree respectfully and hand over work. |
| Sales | All 12 spoken language options | Discover needs, respond to price objections, close a sale, follow up and retain customers. |

The [interface](src/lib/languages.ts) supports **English, Hinglish, Bengali, Tamil, Telugu, Marathi, Hindi, Gujarati, Kannada, Malayalam, Punjabi and Odia**. Use the header menu or tap a dot on the India map and then its language bubble. Technical paths keep the programming language separate from the podcast language. Communication lessons and calls stay in English.

- **My path** resumes at the current activity. Use the information button beside a skill for its guide. Progress is saved separately for each skill and practice language.
- **Practice** combines short explanations, quizzes, matching, ordering and hands-on tasks. Coding activities use calculated previews without running arbitrary code.
- **Progress** awards 10 XP for a newly completed activity and 30 bonus XP plus a badge for a completed milestone. Review mistakes and retry earlier activities. Streaks follow India Standard Time.
- **My profile** sits beside My path. Edit your name, background and learning goal, copy your Account ID beneath the fixed registered email, or log out.

### Podcasts and voice practice

Parthi and Sayan discuss a worked example in each podcast. Read the transcript for free or select **Play**. Algorithms, AI & ML and Sales generate missing audio on demand in the chosen language. Communication includes bundled English audio. If generation is unavailable, the selected transcript remains readable.

The server reuses recordings across accounts that share the same storage. It caches authored clips by content, language and [voice](src/server/voices.ts), then reuses the assembled episode. Personal replies stay out of the shared cache.

Communication and Sales offer three-turn calls. Select **Start call** and allow microphone access. The partner speaks first, listens for the end of your answer and responds to what you said. Each spoken reply can last up to 20 seconds. The same partner stays for the whole call. Parthi leads milestones one and three, and Sayan leads milestone two.

The **Readiness Gap Report** shows evidence from your answers, missed points, suggested wording and a comparison with the previous attempt. The 100 points cover clarity (15), grammar (10), empathy (15), problem-solving (20), relevance (15) and task accuracy (25). The report assesses transcripts without rating pronunciation.

On all four paths, you can take the optional **Grand Interview** early with LoopCredits. Complete all 24 activities through Advanced, including any skipped steps, to take it and retry for free on that path. Opening the interview details costs nothing and leaves your lesson progress unchanged. Each interview has six questions, two per milestone, with up to 30 seconds per answer. It scores task completion, reasoning and clarity separately from the three-turn call rubric.

### Help and support

Open **Help & Support** from My profile or **Contact us** on the landing page. Some lesson, podcast and voice errors also offer a direct way to report the issue.

Support covers all four paths and all 12 interface languages. Reports include a category, a description of up to 1,500 characters and relevant lesson or error context when available. Keep passwords, keys and personal details out of the description. Reports have no attachments.

Signed-in learners can choose a language and tap **Dictate**. Stop the microphone or let the 30-second clip finish to send it to Sarvam for conversion. Cancel during recording to discard it. Review or edit the appended text before submitting. HunarLoop saves only the submitted text. Guests can still type a report.

**My Reports** shows the reporter's own tickets, status and admin replies. Guests can return to Contact us while signed out in the same browser for up to 30 days, provided the support cookie is still present. Replies appear in the app. The **Support inbox** lets admins filter by category or status, reply, and mark a report Open, In progress or Resolved.

## Run locally

Use Node.js 24.x and npm. Run the following commands from the repository root.

```sh
npm ci
npm run dev
```

Open [HunarLoop](http://127.0.0.1:3000). With no cloud settings, the app uses SQLite. If you already have a database URL in `.env.local`, set `HUNARLOOP_BACKEND=sqlite` before starting the app for a separate local database. Use a test email and a unique password. Local SQLite accounts have no email verification or password recovery. Built-in exercises, guided examples, transcripts and bundled recordings work without an API key.

For direct practice, open the [refund callback](http://127.0.0.1:3000/practice), [English Communication](http://127.0.0.1:3000/practice/communication) or [multilingual Sales](http://127.0.0.1:3000/practice/sales). Guests can use guided examples. Live evaluation requires a signed-in account, sufficient credits and an enabled server budget.

## LoopCredits

XP measures progress. LoopCredits pay for individual evaluations. A new account receives **20 free credits once**. Open the balance beside XP to see the wallet and history. Learners can request up to 10 additional credits in total. Requests expire after 24 hours and require admin approval. There are no payments or daily refills.

| Activity | Credits needed to start | Learner charge |
| --- | ---: | --- |
| Exercises, guided practice, transcripts and podcast playback | 0 | Free |
| Support dictation and feedback translation | 0 | Free for signed-in users |
| Custom refund callback | 1 | 1 per successful evaluation |
| Three-turn call | 3 | 1 per successfully evaluated answer |
| Grand Interview before finishing the path | 6 | 1 per successfully evaluated answer |
| Grand Interview after finishing the path | 0 | Free, including retakes |

**Skip for free** advances past eligible activities without awarding a score, XP or completion. Return later to earn the rewards. Replays and failed evaluations are free. Ending a call early keeps charges for answers already evaluated. Provider usage, including new podcast generation, counts against the shared daily limit even when the learner pays no credits.

## Administration

1. Sign in and copy the Account ID from **My profile**. No account is an admin by default.
2. If `.env.local` does not exist, copy [`.env.example`](.env.example) to `.env.local`. Set `HUNARLOOP_ADMIN_ID` to the copied ID. To use live services, add `SARVAM_API_KEY` to the same private file. Keep both values server-side.
3. Restart the local app. The configured account gets an **Admin** badge and a dashboard shortcut in My profile. Open the [dashboard](http://127.0.0.1:3000/admin) to review usage, manage accounts and handle credit requests.
4. Paid calls start **paused with a ₹0 daily limit** on a fresh installation. Set a rupee limit and choose **Save and enable** only when ready to spend. **Stop new paid requests** blocks new paid work. Requests already sent can finish.

Admins can test any activity or interview without advancing past unfinished steps. They can claim 1–10 credits at a time without approval and grant a separate one-time judge allowance of 30 credits. Admin activity appears in usage history and shares the same spending limit.

The dashboard tracks credit history, cache savings and estimated daily and monthly provider spend by feature. The server reserves estimated costs before requests. Figures use India time and exclude GST. Compare [metering rates](src/server/meter.ts) with [Sarvam pricing](https://docs.sarvam.ai/api/getting-started/pricing) and use provider billing for actual costs.

## Privacy and hosting

HunarLoop uses Next.js, React and TypeScript. In local SQLite mode, data defaults to `%LOCALAPPDATA%\HunarLoop` on Windows or `~/.local/share/HunarLoop` elsewhere. Set `HUNARLOOP_DATA_DIR` to choose a private, persistent directory outside the repository and public web root.

- Protect accounts, session digests, progress, credits, support reports and backups. Keep the databases together when restoring. Preserve the `podcasts` directory to reuse generated audio.
- Live features send speech and answer text to Sarvam for processing. Use fictional examples. The app does not save microphone recordings to disk. Local SQLite mode keeps short-lived call state in server memory.
- Keep local environment files, databases, logs, recordings and private exports out of Git. Files under `public/` are accessible to visitors.

### Vercel and Supabase

The Next.js server on Vercel always uses Supabase Auth and Postgres. Missing configuration disables the affected APIs. It never switches to temporary SQLite. A local process uses SQLite unless `HUNARLOOP_DATABASE_URL` is present or `HUNARLOOP_BACKEND=supabase` is selected. Use `HUNARLOOP_BACKEND=sqlite` to keep an offline development profile on your computer. Keep test data and production credentials separate.

1. Use a dedicated Supabase project with email and password authentication. On a **new empty project** apply all four [migrations](supabase/migrations) in filename order once. The private schema has row-level security and no browser grants. On an existing installation, apply only missing migrations in order. Installations with shared audio already configured need just the [Punjabi and Odia migration](supabase/migrations/20261229000100_punjabi_odia.sql) before saving the new language choices. Local accounts and their passwords, progress, reports and balances stay on the original machine.
2. Set the production HTTPS URL as Supabase Auth’s **Site URL**. For the hackathon demo, **Allow new users to sign up** is on and **Confirm email** is off. The submitted email can be unverified. Never use an email address to grant admin rights. This mode can allow duplicate credit claims through throwaway accounts. For a longer public launch, configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp), enable confirmation and verify existing accounts separately.
3. Add the settings below to the Vercel project’s **Production** environment and redeploy. Keep all private values in server-only settings. Never upload an environment file or a local database. Vercel supplies the deployment host and primary production domain automatically. Do not set the manual reverse-proxy variables on Vercel.

| Production setting | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase project URL and publishable key. |
| `HUNARLOOP_DATABASE_URL` | Matching Supabase transaction pooler URI, port 6543, with the password URL-encoded. The server validates the certificate and hostname. |
| `HUNARLOOP_STATE_KEY` | One new random 32-byte key encoded as 64 hex characters, shared by all replicas. Store securely. Changing it invalidates active practice state. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Authenticated storage for shared lesson audio when using Cloudinary. |
| `HUNARLOOP_MEDIA_BACKEND` | Use `postgres` for the private 128 MiB demo cache of lesson clips, reusable opening prompts and MP3s. Leave unset to write to Cloudinary with an upload-capable key. Existing assets remain readable by storage location. |
| `SARVAM_API_KEY` | Optional for metered services. Keep the admin switch paused during setup. |
| `HUNARLOOP_ADMIN_ID` | Copy the 32-character Account ID from **My profile** for each trusted admin. Use one ID or separate multiple IDs with commas or line breaks in this same server-only variable. Keep existing IDs when adding someone. Save and redeploy Production after each change. |
| `HUNARLOOP_PODCAST_CACHE_READY` | Set to 1 for a fresh on-demand cache. If importing recordings, keep this unset or 0 until import verification succeeds. |

Postgres holds profile and learning data, support tickets, rate limits, credits and budget reservations. Short-lived voice session and evaluation state is encrypted on the server. Personal microphone audio is excluded from the shared media cache. Keep the state key, database backups and the service credentials private. Use a different database for staging. Check signup, sign-in, profile edits, support, access controls, cached playback and budget limits after connecting the production settings.

#### Optional import of existing recordings

Use Node 24 on the machine with the original backup. Keep generation paused. First validate the podcast folder offline. The first command reads only the backup. The second command **writes** authenticated media to Cloudinary and cache references to Postgres, so run it only when ready to transfer these recordings. Use a private local configuration for the target project with `HUNARLOOP_BACKEND=supabase`. No Sarvam synthesis is required.

```sh
node --conditions=react-server scripts/backfill-podcasts.mjs "<backup>/podcasts"
node --conditions=react-server --env-file=.env.local scripts/backfill-podcasts.mjs "<backup>/podcasts" --apply
```

After successful verification, set `HUNARLOOP_PODCAST_CACHE_READY=1` and redeploy. Keep the original backup until playback is confirmed.

### Self-hosted SQLite only

The default npm scripts bind to loopback. Keep development private. The legacy SQLite hosting configuration supports **pre-approved accounts only**. SQLite mode does not include email verification, password recovery or an open public registration service. Keep signup closed on an internet-facing instance. These settings do not provision hosting.

1. Use one long-running Node.js 24 process with a private persistent volume. Pre-create a dedicated absolute `HUNARLOOP_DATA_DIR` outside the app directory and any web root. On Linux use the service account as owner, mode `0700` and a restrictive umask such as `0077`. On Windows restrict the folder ACL to the service account and authorized operators. Secure the backups, prevent public file access and test restores. Ephemeral hosts and multiple stateless replicas cannot reliably preserve SQLite, request limits or active calls.
2. Before exposing any traffic, provision accounts privately on loopback with the intended database. Independently verify each person's identity and control of the account. Copy their opaque Account ID from My profile. Set `HUNARLOOP_VERIFIED_IDS` to a comma-separated list of these 32-character lowercase hexadecimal IDs. An absent or malformed list admits nobody. Include the admin's ID here and set `HUNARLOOP_ADMIN_ID` separately. Remove access by blocking the account or updating the list and restarting. Granting credits never grants access. An internet-facing self-service signup flow will need a verified identity provider and separate abuse controls.
3. Set `HUNARLOOP_ORIGIN` to exactly one canonical origin such as `https://learn.example.org` without credentials, path, trailing slash, query or fragment. Generate a fresh 32-byte random secret encoded as 64 lowercase hex characters. Set it as `HUNARLOOP_PROXY_SECRET` only on the reverse proxy and app server. Store secrets in the host's protected configuration. Leave the hosted settings entirely unset for local development.
4. Terminate TLS on a trusted reverse proxy, redirect HTTP, restrict the upstream to that proxy and reject other hostnames. Strip client-supplied forwarding and `X-HunarLoop-*` headers. On each upstream request overwrite `Host` with the configured host including any nondefault port, `X-Forwarded-Proto` with `https`, `X-HunarLoop-Proxy` with the secret, and `X-HunarLoop-Client` with the canonical client IP determined by the trusted edge. Omit `Forwarded`. If set, `X-Forwarded-Host` must exactly match `Host`. Preserve the browser's Origin and Fetch Metadata headers. Never log the secret, cookies, request bodies, learner speech or transcripts.
5. Set edge connection, per-client rate and upload time limits. Buffer uploads with a validated Content-Length, reject compressed bodies and cap requests at 2,101,248 bytes. The app enforces stricter per-route byte limits and per-client windows for hosted traffic. Serve dynamic pages and APIs without shared caching. Preserve Set-Cookie, CSP and security headers. See the Next.js guides on [self-hosting](https://nextjs.org/docs/app/guides/self-hosting) and [content security policy](https://nextjs.org/docs/app/guides/content-security-policy).
6. Build with `npm run build` and run the production app behind the private proxy. Before opening access, test HTTPS and denied direct requests, sign-in, guest reports, admin isolation, CSP, audio and microphone access, durable storage and backup recovery on the actual host. Keep provider access disabled until account approvals, abuse controls and the daily spending limit have been checked. Separate production from developer keys, sessions, reports and test data.

## Checks

The following checks do not start an application server. The automated tests use local SQLite and an isolated Postgres database with simulated provider responses.

```sh
npm run lint
npm run typecheck
npm test
npm audit --package-lock-only --ignore-scripts
npm run build
```

To run the browser suite after a successful build, use a clean test environment without production credentials.

```sh
npm run test:e2e
```

The browser suite starts an isolated production server on port 3137 and uses mocked provider responses and synthetic audio. On Windows it uses installed Chrome. Elsewhere install Playwright Chromium or set `PLAYWRIGHT_CHANNEL` to an installed browser channel.

**Made with ❤️ for Sarvam Year-End Hackathon.**
