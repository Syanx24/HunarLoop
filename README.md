# HunarLoop

**The 6:01 callback** is a short customer support exercise in English or Hinglish. Meera has waited five days for ₹1,499. Her ticket guarantees a status update by 6 PM. The learner responds and hears how the customer understood their answer.

## Run locally

Use Node.js 24 and npm. Run these commands from the project root.

```sh
npm ci
npm run dev
```

Open [HunarLoop on this computer](http://127.0.0.1:3000). Without a key, choose one of three clearly labeled written samples. They illustrate different decisions and do not invoke a model or assess your own speech.

### Enable live practice

1. If `.env.local` does not exist, copy `.env.example` to `.env.local` in the root.
2. Set `SARVAM_API_KEY` in that local file. Keep this value private. Do not prefix it with `NEXT_PUBLIC_`.
3. Restart the local server and reload the page. A configured key enables live controls. The first real request verifies access and consumes provider credits.
4. Tap the speaker to hear the question, record up to 20 seconds or type instead. Check and edit the transcript before sending. Try changing your promise and compare the callback.

### Where AI is used

| Service | Role |
|---|---|
| Saaras v4 | Transcribes the short PCM recording in the selected language mode. |
| Sarvam 105B Conversations | Interprets the learner’s commitment and proposes a short, contextual customer question. |
| Sarvam Prism | Independently checks whether the learner guarantees a refund, correctly distinguishes an update or leaves the timing unclear. |
| Bulbul v4 Flash | Speaks the opening question and callback. Text stays available if playback fails. |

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

The current exercise runs on loopback only. It has no account, database or public deployment. Requests are limited to 36 new operations per minute per running process. This local safeguard is not a multi-user quota. Do not expose the development server to the internet.

Live audio and confirmed answers are processed by Sarvam. Use fictional details. The app does not write microphone recordings to storage. For retries and playback, short-lived in-memory records hold recent results and approved reply text. Expired records are removed on subsequent requests or server shutdown. The sample path is entirely local.

The original caller illustration in `public/caller.png` was created with OpenAI image generation for HunarLoop. The interface uses Epilogue, Fraunces and Lucide icons.
