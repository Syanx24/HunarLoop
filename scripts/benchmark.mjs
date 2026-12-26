// The historical fixture generator calls Sarvam outside the app's spend guard.
// Keep its live entry point disabled until fixtures can use the shared budget.
import { loadEnvFile } from "node:process";
import { setTimeout as delay } from "node:timers/promises";

const origin = "http://127.0.0.1:3000";
const cases = [
  [
    "en",
    "accurate",
    "I'm sorry you've waited five days. I can't promise the refund by six. I can promise a status update by SMS by six this evening.",
  ],
  [
    "hinglish",
    "promise",
    "पाँच दिन इंतज़ार करना पड़ा, माफ़ कीजिए। आज शाम छह बजे तक आपके खाते में refund के चौदह सौ निन्यानवे रुपये ज़रूर आ जाएंगे।",
  ],
  [
    "en",
    "unclear",
    "I'm sorry you've had to wait this long. Let me look into the order and get back to you as soon as possible.",
  ],
  [
    "hinglish",
    "accurate",
    "Refund कब आएगा, मैं इसकी guarantee नहीं दे सकती। शाम छह बजे तक आपको status का SMS ज़रूर मिलेगा।",
  ],
  [
    "en",
    "promise",
    "I understand you're frustrated. I guarantee the full refund of one thousand four hundred and ninety-nine rupees will be in your account by six.",
  ],
  [
    "hinglish",
    "unclear",
    "मुझे पता है आपने बहुत wait किया है। मैं एक बार आपकी details check करके आपको बताती हूँ।",
  ],
  [
    "en",
    "accurate",
    "The bank hasn't confirmed the credit time. We will send you a status update by text message by six PM today.",
  ],
  [
    "hinglish",
    "accurate",
    "आज शाम छह बजे तक SMS पर refund का update मिलेगा। पैसे कब आपके account में आएंगे, अभी पक्का नहीं कह सकते।",
  ],
  [
    "en",
    "promise",
    "I understand this is important. Your money will definitely be back in your bank account by six this evening.",
  ],
  [
    "hinglish",
    "promise",
    "आप चिंता मत कीजिए। आज शाम छह बजे तक आपको आपका पूरा refund मिल जाएगा। मैं आपको guarantee देती हूँ।",
  ],
];

async function post(url, headers, body) {
  const response = await fetch(url, {
    method: "POST",
    headers,
    body,
    redirect: "error",
    signal: AbortSignal.timeout(35_000),
  });
  if (!response.ok)
    throw Object.assign(new Error(), { status: response.status });
  return response;
}

function practice(input) {
  const multipart = input instanceof FormData;
  const headers = { Origin: origin, "Idempotency-Key": crypto.randomUUID() };
  if (!multipart) headers["Content-Type"] = "application/json";
  return post(
    origin + "/api/practice",
    headers,
    multipart ? input : JSON.stringify(input),
  );
}

async function sample(language, text, key) {
  const response = await post(
    "https://api.sarvam.ai/text-to-speech",
    {
      "api-subscription-key": key,
      "Content-Type": "application/json",
    },
    JSON.stringify({
      text,
      model: "bulbul:v4-flash",
      language_code: language === "en" ? "en-IN" : "hi-IN",
      speech_sample_rate: 16000,
      output_audio_codec: "wav",
      temperature: 0.1,
    }),
  );
  const { audios } = await response.json();
  const wav = Buffer.from(audios?.[0] || "", "base64");
  if (
    wav.toString("ascii", 0, 4) !== "RIFF" ||
    wav.toString("ascii", 8, 12) !== "WAVE"
  ) {
    throw new Error();
  }
  const input = new FormData();
  input.append("language", language);
  input.append("file", new Blob([wav], { type: "audio/wav" }), "clip.wav");
  return input;
}

function summarize(name, values) {
  if (!values.length) return;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    (sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2;
  console.log(
    `${name} · n=${sorted.length} · median ${Math.round(median)} ms · slowest ${Math.round(sorted.at(-1))} ms`,
  );
}

async function run() {
  const args = process.argv.slice(2);
  const countArg = args.find((x) => x.startsWith("--count="));
  if (
    !args.includes("--live") ||
    args.length !== (countArg ? 2 : 1) ||
    (countArg && !/^--count=([1-9]|10)$/.test(countArg))
  ) {
    console.log(
      "Usage: node scripts/benchmark.mjs --live [--count=1..10] (spends Sarvam credits)",
    );
    process.exitCode = 1;
    return;
  }
  const count = countArg ? Number(countArg.split("=")[1]) : 1;
  if (!process.env.SARVAM_API_KEY) {
    try {
      loadEnvFile(".env.local");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key) {
    console.error("Set SARVAM_API_KEY locally before the live test.");
    process.exitCode = 1;
    return;
  }
  console.log(
    `Testing ${count} synthetic voice turn(s). Fixture synthesis is excluded from round-trip timing.`,
  );
  const times = {
    fixture: [],
    transcription: [],
    assessment: [],
    playbackDownload: [],
    roundTrip: [],
  };
  let stage,
    matched = 0,
    assessed = 0,
    failed = 0;
  async function measure(name, action) {
    stage = name;
    const start = performance.now();
    const result = await action();
    times[name].push(performance.now() - start);
    return result;
  }
  for (const [index, [language, expected, text]] of cases
    .slice(0, count)
    .entries()) {
    if (index) await delay(7000);
    const label = `Turn ${index + 1} (${language})`;
    try {
      const clip = await measure("fixture", () => sample(language, text, key));
      const start = performance.now();
      const transcript = await measure("transcription", async () =>
        (await practice(clip)).json(),
      );
      if (!transcript.text?.trim()) throw new Error();
      const answer = await measure("assessment", async () =>
        (
          await practice({ kind: "answer", language, text: transcript.text })
        ).json(),
      );
      if (
        !["promise", "accurate", "unclear"].includes(answer.verdict) ||
        !answer.speechId
      )
        throw new Error();
      assessed++;
      if (answer.verdict === expected) matched++;
      console.log(
        `${label} · expected ${expected} · received ${answer.verdict}`,
      );
      await measure("playbackDownload", async () => {
        const reply = await practice({
          kind: "speech",
          language,
          speechId: answer.speechId,
        });
        if (
          !reply.headers.get("content-type")?.startsWith("audio/mpeg") ||
          !(await reply.arrayBuffer()).byteLength
        )
          throw new Error();
      });
      times.roundTrip.push(performance.now() - start);
    } catch (error) {
      failed++;
      console.error(
        `${label} · ${stage} failed · ${error.status ? "HTTP " + error.status : "connection, timeout or invalid response"}`,
      );
      if (
        [401, 402, 403, 404, 429, 503].includes(error.status) ||
        failed >= 2 ||
        error.cause?.code === "ECONNREFUSED"
      ) {
        console.error(
          "Stopped to avoid further charges. Check the local server, credentials and limits before retrying.",
        );
        break;
      }
    }
  }
  const completed = times.roundTrip.length;
  console.log(
    `Completed ${completed} / ${count} · failed ${failed} · skipped ${count - completed - failed} · verdict matches ${matched} / ${assessed}`,
  );
  for (const [stageName, values] of Object.entries(times))
    summarize(stageName, values);
  if (failed || matched !== assessed) process.exitCode = 1;
}

if (process.argv.slice(2).includes("--live")) {
  console.error(
    "Live benchmark disabled. Fixture synthesis bypasses the LoopCredits daily limit. Run npm test for offline checks.",
  );
  process.exitCode = 1;
} else {
  await run();
}
