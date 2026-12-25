# HunarLoop

HunarLoop offers four learning paths. Each has six lessons and three milestones. Pick a skill and language, then open **My path**. Listen to a short conversation between Mira and Kabir or read the transcript. Practise the idea, use the feedback and try again until you get it right. Each correct answer unlocks the next lesson. Every second lesson earns a milestone badge.

| Skill | Language options | Lessons |
|---|---|---|
| Data structures and algorithms (DSA) | C, C++, Java, Python | Read an array, find a match, search a sorted array, build running totals, query a range, slide a window |
| AI and machine learning | Python | Choose a target, split data, measure accuracy, spot a false alarm, measure precision and recall |
| Communication skills | English | Give a clear update, clarify a request, handle a customer callback, give feedback, push back respectfully, hand over a task |
| Sales | English, Hinglish, Bengali, Tamil, Telugu, Marathi, Hindi, Gujarati, Kannada, Malayalam | Discover needs, handle a price objection, close a sale, follow up, recommend upgrades, retain a customer |

Each lesson has a four-turn conversation between Mira and Kabir. Use **Podcast language** to listen or read in English, Hinglish, Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada or Malayalam. Each of the 24 lessons has ten scripts. The selection is remembered for that path in the current browser tab and leaves the programming or practice language unchanged. Sales starts with the selected practice language. The other paths start in English.

Coding tasks use interactive code examples and calculated previews. They do not execute user code. Sales tasks use localized conversations with authored replies and coaching. Live voice is available in the callback exercise with a configured Sarvam key. The standalone callback demo supports both English and Hinglish.

## Run locally

Use Node.js 24 and npm. Run these commands from the project root.

```sh
npm ci
npm run dev
```

Open [HunarLoop on this computer](http://127.0.0.1:3000). You can also [try the customer support demo](http://127.0.0.1:3000/practice) without an account. In **The 6:01 callback**, Meera’s ticket guarantees a status update by 6 PM. Without a key, choose one of three sample replies to see how Meera might interpret your answer. Samples use no model and do not assess your own speech.

### Local accounts

Use a test email and a unique password. This local version does not send verification or password reset emails. The account is created when you confirm your language. Progress is separate for each skill and language. Starting practice saves your place so you can resume the challenge or replay the podcast. Reviewing an earlier lesson keeps your current progress. The local database upgrades existing profiles on first use.

The server stores local profiles, salted scrypt password hashes and session token digests in SQLite. On Windows the default file is `%LOCALAPPDATA%\HunarLoop\accounts.sqlite`. On other systems it defaults to `~/.local/share/HunarLoop/accounts.sqlite`. Set `HUNARLOOP_DATA_DIR` to use a different private folder outside the repository. Sessions use an HTTP-only cookie and expire after seven days. Logging out revokes the current session.

### Enable Bulbul podcasts and live practice

1. If `.env.local` does not exist, copy `.env.example` to `.env.local` in the root.
2. Set `SARVAM_API_KEY` in that local file. Keep this value private. Do not prefix it with `NEXT_PUBLIC_`.
3. Restart the local server and reload the page. A configured key enables Bulbul narration and the live callback controls. Provider requests consume credits.
4. For a podcast, open any unlocked lesson, select a spoken language and press Play. Selecting a transcript line starts from that speaker.
5. For the live callback, tap the speaker to hear the question, record up to 20 seconds or type instead. Check and edit the transcript before sending. Try changing your promise and compare the callback.

### Podcast playback and caching

Opening the player and changing languages only load the transcript and availability. The first play requests up to four short WAV clips using two [Bulbul v4 Flash voices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/voices). The server sends only authored dialogue and voice settings to Sarvam. It balances the clips, varies pauses and calculates transcript timings from the joined audio. Replays and concurrent requests reuse successful lines. The local server allows 32 uncached podcast lines per minute.

The cache lives in the podcasts subfolder of the local account data directory, outside the repository. It holds lesson speech shared across local accounts. Editing a line or its voice settings changes its cache key. If a voice request fails or there is no API key, the player uses the matching offline recording when available. The 78 bundled MP3s cover English for every path and all ten Sales languages. Those recordings use Windows speech synthesis for English and eSpeak NG for regional voices. Other language combinations still have readable transcripts and an option to switch to English.

### Where AI is used

| Service | Role |
|---|---|
| Saaras v4 | Transcribes the short PCM recording in the selected language mode. |
| Sarvam 105B Conversations | Interprets the learner’s commitment and proposes a short, contextual customer question. |
| Sarvam Prism | Independently checks whether the learner guarantees a refund, correctly distinguishes an update or leaves the timing unclear. |
| Bulbul v4 Flash | Voices both podcast hosts, the opening question and the customer callback. Text stays available if playback fails. |

The server checks agreement and evidence before giving a definite result. Unclear answers receive a clarification prompt. The clock and ticket are simulated. No actual SMS or financial action takes place.

## Tests

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

The browser suite runs an isolated production server on port 3137. It uses installed Chrome on Windows. Elsewhere install Playwright Chromium or set `PLAYWRIGHT_CHANNEL` to a compatible installed channel. These automated checks use synthetic audio and mocked provider responses.

### Optional metered benchmark

With live practice running on port 3000, run `npm run benchmark -- --live --count=1` for a single synthetic round trip. Increase to 10 for the bilingual set after checking your available credits. Each case uses Bulbul twice, once for the synthetic input and once for playback, plus transcription, dialogue and classification. The command reports timing, errors and agreement with the fixture labels. Listen on a real device separately to judge pronunciation and conversational pacing.

## Scope and privacy

The app runs on loopback only. The practice API limits requests to 36 new operations per minute per running process. This local safeguard is not a multi-user quota. Do not expose the development server to the internet.

Live audio and confirmed answers are processed by Sarvam. Use fictional details. The app does not write microphone recordings to storage. For retries and playback, short-lived in-memory records hold recent results and approved reply text. Expired records are removed on subsequent requests or server shutdown. The sample path is entirely local. Practice results are self-study checkpoints. The browser checks answers for the built-in challenges and the server tracks lesson order and completion.

HunarLoop uses original SVG illustrations for the skateboarder, scooter rider, ringing phone and skill icons, with Outfit, Noto Sans and Lucide interface icons.
