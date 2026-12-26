# HunarLoop

HunarLoop helps students and first-time professionals practise algorithms, machine learning, workplace communication and sales. Learners work through short challenges, speak to a simulated customer or colleague, and use feedback from their own answers to improve on the next attempt.

**Sarvam Year-End Hackathon · Track 04 · Learn a New Skill**

[Run locally](#run-locally) · [Try the demo](#try-the-refund-callback) · [Languages](#language-support) · [Sarvam products](#sarvam-products) · [Tests](#tests)

## Try the refund callback

After [starting the app](#run-locally), open [The 6:01 callback](http://127.0.0.1:3000/practice). You can try it without an account.

1. Choose **Bengali (বাংলা)**, **Tamil (தமிழ்)** or another option in the practice language menu. Read Aditi’s ticket. The company has promised an SMS by 6 PM. Her bank has given no date for the ₹1,499 refund.
2. Choose a sample that promises the money by 6 PM. Signed-in learners can start a one-credit evaluation when the daily budget allows, then record or type their own answer. Review the transcript before sending it.
3. See how Aditi responds at 6:01 PM. Try again and explain exactly what the SMS will confirm. Compare the two responses.

The refund callback checks one commitment. For a full three-turn conversation, open [English Communication](http://127.0.0.1:3000/practice/communication) or [Bengali Sales](http://127.0.0.1:3000/practice/sales). These practice links work without signing in and leave course progress unchanged.

Guests can practise with guided examples for free. To use live mode, sign in, choose **Start call** for 3 LoopCredits and allow microphone access. The partner speaks first. When you see **Listening**, answer naturally. A pause of about 1.3 seconds sends your reply. After three replies, your **Readiness Gap Report** opens automatically. The mic is muted while the partner speaks. Use **Mute** to pause or **Manual mode** to review transcripts before submitting. If a reply reaches the 20-second limit, the app asks you to check the transcript. Live speech and replies use Sarvam credits.

## Language support

HunarLoop has **ten language options** across the interface, podcast transcripts and narration, Sales practice and guest callback. These include eight Indian languages, English and Hinglish, the Hindi–English mixed mode. The table shows how the server sends each selection to Sarvam for live speech.

| Language | Menu label | App code | Saaras v4 input | Bulbul v4 Flash output |
|---|---|---|---|---|
| English | English | `en` | `en-IN` | `en-IN` |
| Hinglish | Hinglish | `hinglish` | `unknown` with `codemix` | `hi-IN` with bilingual voices |
| Bengali | বাংলা | `bn` | `bn-IN` | `bn-IN` |
| Tamil | தமிழ் | `ta` | `ta-IN` | `ta-IN` |
| Telugu | తెలుగు | `te` | `te-IN` | `te-IN` |
| Marathi | मराठी | `mr` | `mr-IN` | `mr-IN` |
| Hindi | हिन्दी | `hi` | `hi-IN` | `hi-IN` |
| Gujarati | ગુજરાતી | `gu` | `gu-IN` | `gu-IN` |
| Kannada | ಕನ್ನಡ | `kn` | `kn-IN` | `kn-IN` |
| Malayalam | മലയാളം | `ml` | `ml-IN` | `ml-IN` |

The header menu changes the interface and remembers your choice for a year. It preserves your course, progress and practice language. For example, you can keep a C++ course, read the interface in Bengali and listen to a podcast in Tamil. Workplace conversations in the Communication path are in English.

See the [language labels](src/lib/languages.ts), [course choices](src/lib/profile.ts), [multilingual refund scenario](src/lib/scenario.ts), [voice pairs](src/server/voices.ts) and [language-switching tests](tests/locales.spec.ts).

## Sarvam products

Four Sarvam products power the live experience. The server calls them with one `SARVAM_API_KEY`.

| Product and model | How HunarLoop uses it | Implementation |
|---|---|---|
| **Saaras v4** · `saaras:v4` | Transcribes a recorded reply into editable text. Mixed Hindi and English use code-mixed transcription. | [Guest callback](src/server/sarvam.ts) and [milestone calls](src/server/roleplay.ts) |
| **Sarvam 105B Conversations** · `sarvam-105b-conversations` | Generates a customer reaction based on the learner’s words. In a milestone call it checks the current answer against the scenario and returns evidence for the rubric. | [Dialogue](src/server/sarvam.ts) and [roleplay grading](src/server/roleplay-grading.ts) |
| **Sarvam Prism** · `sarvam-prism` | Independently checks whether the guest response promises money, explains the SMS commitment correctly or leaves the timing unclear. The app compares this result with the dialogue model’s verdict. | [Independent commitment check](src/server/sarvam.ts) and [tests](src/server/sarvam.test.ts) |
| **Bulbul v4 Flash** · `bulbul:v4-flash` | Speaks Parthi and Sayan’s podcast dialogue, fixed opening questions and contextual spoken replies. | [Podcast generation](src/server/podcast.ts), [voice practice](src/server/roleplay.ts) and [guest playback](src/app/api/practice/route.ts) |

In the guest demo, the two checks must agree for a definite verdict. In longer calls, the server verifies transcript evidence and calculates the score from fixed weights. Prism is specific to the guest demo. The ticket and clock are simulated. No SMS is sent and no money moves.

## Learning paths

Each path contains **six lessons and 24 activities** across three milestones. Each milestone mixes short explanations, quizzes, matching or ordering, one podcast with optional audio, hands-on practice and a final challenge. Open **My path** to resume.

| Skill | Language options | Lessons |
|---|---|---|
| Data structures and algorithms (DSA) | C, C++, Java, Python | Read an array, find a match, search a sorted array, build running totals, query a range, slide a window |
| AI and machine learning | Python | Choose a target, split data, measure accuracy, spot a false alarm, measure precision and recall |
| Communication skills | English | Give a clear update, clarify a request, handle a customer callback, give feedback, push back respectfully, hand over a task |
| Sales | English, Hinglish, Bengali, Tamil, Telugu, Marathi, Hindi, Gujarati, Kannada, Malayalam | Discover needs, handle a price objection, close a sale, follow up, recommend upgrades, retain a customer |

Each podcast features Parthi and Sayan. Read the transcript or use **Podcast language** to change the narration. The player remembers the choice for the path and interface language in the current tab. Sales starts in the selected practice language. Other paths start in the interface language.

Coding tasks use interactive code examples and calculated previews. They do not execute user code. Each new completed activity earns 10 XP. Each milestone adds a badge and 30 bonus XP. Repeat a missed activity from **Review mistakes**. Streaks count consecutive days with successful practice across the account, using India Standard Time. Earlier progress carries over to the corresponding step on each path.

### Voice practice

Communication and Sales include three-turn calls. Aditi handles the first and third milestones and Arjun the second. The same person speaks throughout each call. In live mode, select **Start call**, record or type a reply and check the transcript before submitting it. In guided mode choose written samples. The guest refund demo supports the same ten languages as Sales and starts in the selected interface language.

The Readiness Gap Report shows examples from the learner's answers, suggested wording and a comparison with the prior score. The six weights are clarity (15), grammar (10), empathy (15), problem-solving (20), relevance (15) and task accuracy (25). Each criterion earns its weight times the fraction of the three turns meeting that check, rounded to the nearest point. A score of 60 unlocks the next activity. Guided mode uses authored examples and text checks. Neither mode rates pronunciation or delivery.

## Run locally

Use Node.js 24 and npm. Run these commands from the project root.

```sh
npm ci
npm run dev
```

Open [HunarLoop on this computer](http://127.0.0.1:3000) or [try the guest demo](http://127.0.0.1:3000/practice). No API key is needed for the sample replies, local exercises, transcripts or bundled recordings. Samples demonstrate outcomes without assessing your own speech.

### Local accounts

Use a test email and a unique password. This local version does not send verification or password reset emails. The account is created when you confirm your language. Progress is separate for each skill and language. Starting practice saves your place so you can resume the challenge or replay the podcast. Reviewing an earlier lesson keeps your current progress. The local database upgrades existing profiles on first use.

The server stores local profiles, salted scrypt password hashes and session token digests in SQLite. On Windows the default file is `%LOCALAPPDATA%\HunarLoop\accounts.sqlite`. On other systems it defaults to `~/.local/share/HunarLoop/accounts.sqlite`. Set `HUNARLOOP_DATA_DIR` to use a different private folder outside the repository. Sessions use an HTTP-only cookie and expire after seven days. Logging out revokes the current session.

### LoopCredits and the local admin dashboard

Open the coin balance beside XP in **My path**. Each local account receives six welcome credits once. Local accounts do not verify email addresses. On each subsequent active day, up to three credits refill the free balance to nine. The mock checkout adds up to ten demo credits over the account's lifetime, including split claims. It never collects payment details. An administrator can grant each judge a one-time allowance of 30 separate credits.

Guided practice, built-in exercises, podcast transcripts and existing recordings are free. **Skip for free** unlocks the next step without adding a score, XP or a completed badge. Return to a skipped activity and finish it to earn those rewards. Custom callback feedback costs one LoopCredit. A three-turn live call with a report costs three. An abandoned call releases its hold on exit or after 20 minutes of inactivity. Estimated provider usage still counts against the daily cap.

1. Sign in using the account that should be the administrator and copy **Account ID** from the bottom of its wallet.
2. Set `HUNARLOOP_ADMIN_ID` in your private `.env.local` to that exact ID and restart the local server. No account has admin access by default.
3. While signed in, open the [Admin dashboard](http://127.0.0.1:3000/admin). Set a daily rupee limit and use **Save and enable** only when ready for real usage. The initial setting is **off**, with a ₹0 cap. **Stop new paid requests** blocks further metered requests. Already sent requests can finish.
4. The cap and reports use India time. Estimates exclude GST and use [Sarvam pay-as-you-go prices](https://docs.sarvam.ai/api/getting-started/pricing). Review `src/server/meter.ts` if rates change. Costs are reserved before sending and adjusted when token counts are returned. Unknown usage keeps the conservative reservation. Check provider billing for actual costs.

Credits, controls and usage estimates persist in `credits.sqlite` in the local data folder. The dashboard lists opaque account IDs, usage totals and the latest 40 wallet entries per account. Keep this database with the corresponding accounts database when backing up.

### Enable Bulbul podcasts and live practice

1. If `.env.local` does not exist, copy `.env.example` to `.env.local` in the root.
2. Set `SARVAM_API_KEY` in that local file. Keep this value private. Do not prefix it with `NEXT_PUBLIC_`.
3. Restart the local server and reload the page. An administrator must also enable the daily budget. Only server-side requests use this key.
4. For podcasts, press Play to hear a cached or bundled recording. Select **Start AI narration** to generate new audio within the administrator's shared budget for zero learner credits. Selecting a transcript line starts from that speaker.
5. For the live callback, tap the speaker to hear the question, record up to 20 seconds or type instead. Check and edit the transcript before sending. Try changing your promise and compare the callback.

### Podcast playback and caching

Opening the player and changing languages only load the transcript and availability. Explicit first-time AI narration requests up to four short WAV clips using two [Bulbul v4 Flash voices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/voices). The server sends only authored dialogue and voice settings to Sarvam. It balances the clips, varies pauses and saves the finished audio with its transcript timings. Every learner who has unlocked that lesson can replay the same spoken language without another Sarvam request, even after a server restart.

The server keeps the finished episodes in `podcasts/cache.sqlite` and the individual WAV clips alongside it in the local data directory. Keep this folder on persistent storage. Accounts and server processes using the same directory share recordings. Separate installations have independent caches. The cache contains only lesson audio and timing data. Each learner's progress stays separate.

Concurrent first plays share the work. A failed request, an edited line or a voice change only requires generating the affected clips. Older saved clips can be mixed locally on first replay. If the server cannot open storage for a new recording, it skips paid synthesis. Each server process allows 32 uncached podcast lines per minute.

When Bulbul audio is unavailable, the player uses the matching offline recording when available. The 78 bundled MP3s cover English for every path and all ten Sales languages. Those recordings use Windows speech synthesis for English and eSpeak NG for regional voices. Other language combinations still have readable transcripts and an option to switch to English.

Reusable opening prompts and scripted follow-ups share a voice cache. Individual replies and recordings never enter the shared cache.

## Tests

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

The browser suite runs an isolated production server on port 3137. It uses installed Chrome on Windows. Elsewhere install Playwright Chromium or set `PLAYWRIGHT_CHANNEL` to a compatible installed channel. These automated checks use synthetic audio and mocked provider responses.

The old direct-to-provider live benchmark is disabled so it cannot spend outside the shared budget.

## Scope and privacy

The app runs on loopback only. The daily budget applies across all accounts, including mock and judge balances. Do not expose the development server to the internet.

Live audio and confirmed answers are processed by Sarvam. Use fictional details. The app does not write microphone recordings to storage. For retries and playback, short-lived in-memory records hold recent results and approved reply text. Expired records are removed on subsequent requests or server shutdown. The sample path is entirely local. Practice results are self-study checkpoints. The browser checks answers for the built-in challenges and the server tracks lesson order and completion.

HunarLoop uses original SVG illustrations for the skateboarder, scooter rider, ringing phone and skill icons, with Outfit, Noto Sans and Lucide interface icons.
