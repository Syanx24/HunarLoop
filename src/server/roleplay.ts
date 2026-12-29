import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { answerLength, callSeconds, type CallPath, type InterviewPath, type RolePath, type RoleState } from "@/lib/roleplay";
import { interviewCase, type Interview } from "./interview-cases";
import { interviewMark, interviewReport } from "./interview-grading";
import { roleScene, type Scene } from "./roleplay-scenes";
import { examples, gapReferences, gapReport, localMark, modelMark, nextPrompt, type Mark } from "./roleplay-grading";
import { configured, request, voicePodcastTurn, type PodcastTurn } from "./sarvam";
import { fixedPromptAudio, voices } from "./podcast";
import { validateTurn } from "./podcast-audio";
import { validRecording } from "./audio";
import { beginDebit as beginLocalDebit } from "./credits";
import { chargeVoiceQuestion, lastInterview, requireDebit, reverseDebit } from "./credit-store";
import { voiceTransaction } from "./pg-credits";
import { seal, unseal } from "./private-state";
import { cloudEnabled, transaction, type Db } from "./postgres";
import { withSpend } from "./meter";
import { feedbackTicket } from "./feedback-ticket";

export class RoleError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Charge = { userId: string; requestId: string; earnedInterview?: boolean };

type Session = {
  owner: string;
  charge?: Charge;
  expires: number;
  ended?: boolean;
  voiced?: number;
  state: RoleState;
  marks: Mark[];
  pending?: { answer: string; turn: number; result: Promise<RoleState> };
  privateAudio: Map<number, Promise<Buffer>>;
  lastRecording?: { digest: string; result: Promise<string> };
} & (
  | { interview: true; scene: Interview; path: InterviewPath }
  | { interview: false; scene: Scene; path: RolePath }
);

const sessions = new Map<string, Session>();
const calls: number[] = [];
const lifetime = 20 * 60_000;

function reserve() {
  const now = Date.now();
  while (calls.length && calls[0] < now - 60_000) calls.shift();
  if (calls.length >= 36) throw new RoleError(429, "Please try a sample or wait a minute.");
  calls.push(now);
}

function prune() {
  const now = Date.now();
  for (const [key, s] of sessions) {
    if (s.expires <= now) sessions.delete(key);
  }
}

// Sessions belong to one sign-in and one lesson. Never store the cookie,
// microphone recording or synthesized audio on disk.
function owner(cookie: string) {
  return createHash("sha256").update(cookie).digest("hex");
}

async function scenario(path: CallPath, charge?: Charge) {
  if (!path.interview) return { interview: false, path, scene: roleScene(path) } as const;
  if (!charge) throw new RoleError(403, "Interviews require a live call.");
  const track = path.skill + ":" + path.interview;
  return { interview: true, path, scene: interviewCase(path, track, await lastInterview(charge.userId, track)) } as const;
}

// A lost paid Start response may be retried after another tab finishes
// Advanced. Never resume the old paid hold from a free interview preview.
function resumeStart(state: RoleState, charge: Charge) {
  if (charge.earnedInterview && !state.earnedInterview)
    throw new RoleError(409, "Start a new interview from your learning path.");
  return state;
}

export async function startRole(cookie: string, path: CallPath, charge?: Charge, accountId = charge?.userId ?? null): Promise<RoleState> {
  const persistent = cloudEnabled();
  if (!persistent) prune();
  const context = await scenario(path, charge);
  const { scene } = context;
  if (charge && !configured()) throw new RoleError(503, "Live practice unavailable.");
  if (charge && !persistent) {
    // Retry a lost Start response without creating another hold or another call.
    for (const session of sessions.values()) {
      if (session.charge?.userId === charge.userId && session.charge.requestId === charge.requestId) {
        return resumeStart(findRole(cookie, path, session.state.id).state, charge);
      }
    }
    // Keep the SQLite debit and insertion into the in-process map synchronous.
    // A second Start must not see a hold before the new session is available.
    beginLocalDebit(charge.userId, charge.requestId, context.interview ? "interview" : "voice", charge.earnedInterview);
  }
  if (!persistent && sessions.size >= 64) {
    // Keep the finite free demo pool from evicting live calls.
    const oldest = [...sessions.values()].find((s) => !s.charge || s.state.report);
    if (oldest) sessions.delete(oldest.state.id);
    else {
      if (charge) await reverseDebit(charge.userId, charge.requestId);
      throw new RoleError(429, "Please try again later.");
    }
  }
  const state: RoleState = {
    id: randomUUID(),
    live: !!charge,
    ...(charge?.earnedInterview && { earnedInterview: true }),
    partner: scene.partner,
    mood: "neutral",
    goal: scene.goal,
    turns: [{ prompt: scene.stages[0].prompt }],
    samples: context.interview ? [] : examples(context.scene, []),
  };
  const session: Session = {
    ...context, owner: owner(cookie), state, charge, marks: [],
    expires: Date.now() + lifetime,
    privateAudio: new Map(),
  };
  if (persistent) return createPersistentRole(session, charge?.userId ?? accountId);
  sessions.set(state.id, session);
  return state;
}

export function findRole(cookie: string, path: CallPath, id: string) {
  prune();
  const s = sessions.get(id);
  if (!s || s.owner !== owner(cookie) ||
    s.path.skill !== path.skill || s.path.lesson !== path.lesson ||
    s.path.interview !== path.interview || s.path.language !== path.language)
    throw new RoleError(410, "This conversation has expired. Start a new one.");
  s.expires = Date.now() + lifetime;
  return s;
}

// Persist only short-lived, authenticated text state. Never serialize a recording,
// synthesized audio, raw cookies, a pending promise or an in-memory provider client.
// Regular scenes contain regexes, so re-create them from the signed-in path.
type SavedRole = {
  owner: string;
  path: CallPath;
  state: RoleState;
  marks: Mark[];
  charge?: Charge;
  interview?: Interview;
  lastRecording?: { digest: string; transcript: string };
  voiced?: number;
};

type StoredRole = {
  id: string; turn: number; account_id: string | null; request_id: string | null;
  state: { sealed: string }; busy: boolean;
};

function expired(): never {
  throw new RoleError(410, "This conversation has expired. Start a new one.");
}

async function snapshot(s: Session) {
  const value: SavedRole = {
    owner: s.owner, path: s.path, state: s.state, marks: s.marks, charge: s.charge,
    interview: s.interview ? s.scene : undefined, voiced: s.voiced,
    lastRecording: s.lastRecording && {
      digest: s.lastRecording.digest, transcript: await s.lastRecording.result,
    },
  };
  return JSON.stringify({ sealed: seal(value) });
}

function restore(row: StoredRole, digest: string, path: CallPath): Session {
  const saved = unseal<SavedRole>(row.state.sealed);
  if (saved.owner !== digest || saved.state.id !== row.id || saved.marks.length !== row.turn ||
      saved.path.skill !== path.skill || saved.path.language !== path.language ||
      saved.path.lesson !== path.lesson || saved.path.interview !== path.interview ||
      (saved.charge && (saved.charge.userId !== row.account_id || saved.charge.requestId !== row.request_id))) {
    expired();
  }
  const { owner, state, marks, charge, voiced, lastRecording } = saved;
  const data = {
    owner, state, marks, charge, voiced, expires: Date.now() + lifetime, privateAudio: new Map(),
    lastRecording: lastRecording && {
      digest: lastRecording.digest, result: Promise.resolve(lastRecording.transcript),
    },
  };
  if (!path.interview) return { ...data, interview: false, path, scene: roleScene(path) };
  if (!saved.interview) expired();
  return { ...data, interview: true, path, scene: saved.interview };
}

async function createPersistentRole(s: Session, accountId: string | null) {
  const { path, charge } = s;
  const insert = async (db: Db) => {
    // Bounded lazy cleanup. Expired sessions cannot be read even before cleanup.
    await db.query(`delete from roleplay_sessions where id in (
      select id from roleplay_sessions where expires_at<=clock_timestamp()
      order by expires_at limit 64 for update skip locked)`);
    await db.query(`insert into roleplay_sessions(
      id,owner_digest,account_id,request_id,skill,locale,lesson,interview_track,state
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`, [
      s.state.id, s.owner, accountId, charge?.requestId ?? null, path.skill, path.language,
      path.lesson ?? null, path.interview ?? null, await snapshot(s),
    ]);
    return s.state;
  };
  if (!charge) return transaction(insert);
  return voiceTransaction(charge.userId, charge.requestId, async (db, debit) => {
    const { rows: [previous] } = await db.query<StoredRole>(`
      select id,turn,account_id,request_id,state from roleplay_sessions
      where account_id=$1 and request_id=$2 and expires_at>clock_timestamp()`,
      [charge.userId, charge.requestId]);
    if (previous) return resumeStart(restore(previous, s.owner, path).state, charge);
    await debit.begin(s.interview ? "interview" : "voice", charge.earnedInterview);
    return insert(db);
  });
}

// A short lease serializes turns across serverless workers.
// Never hold a PostgreSQL connection while awaiting a provider call. A stale
// worker cannot overwrite a new response or debit the next question.
async function claimRole(digest: string, path: CallPath, id: string, accountId: string | null, ticket: string) {
  for (const delay of [0, 125, 250, 500, 1000, 2000, 3000, 4000, 5000]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    const role = await transaction(async db => {
      const { rows: [row] } = await db.query<StoredRole>(`
        select id,account_id,request_id,turn,state,lease_until>clock_timestamp() as busy
        from roleplay_sessions where id=$1 and owner_digest=$2
          and account_id is not distinct from $3::text and expires_at>clock_timestamp()
        for update`, [id, digest, accountId]);
      if (!row) expired();
      const loaded = restore(row, digest, path);
      if (row.busy) return;
      await db.query(`update roleplay_sessions set lease_until=clock_timestamp()+interval '45 seconds',
        state=state||jsonb_build_object('ticket',$2::text) where id=$1`, [id, ticket]);
      return loaded;
    });
    if (role) return role;
  }
  throw new RoleError(409, "This turn is still being processed.");
}

export async function withRole<T>(
  cookie: string, path: CallPath, id: string, accountId: string | null, run: (s: Session) => Promise<T>,
): Promise<T> {
  if (!cloudEnabled()) return run(findRole(cookie, path, id));
  const ticket = randomUUID();
  const s = await claimRole(owner(cookie), path, id, accountId, ticket);
  const { charge } = s;
  const previous = s.marks.length;
  try {
    const result = await run(s);
    const body = s.ended ? undefined : await snapshot(s);
    const save = async (db: Db) => {
      const where = `where id=$1 and state->>'ticket'=$2 and turn=$3
        and expires_at>clock_timestamp() and lease_until>clock_timestamp()`;
      const args = [id, ticket, previous];
      const updated = s.ended
        ? await db.query("delete from roleplay_sessions " + where, args)
        : await db.query(`update roleplay_sessions set state=$4::jsonb,turn=$5,
          expires_at=clock_timestamp()+interval '20 minutes',lease_until=null ${where}`,
          [...args, body, s.marks.length]);
      if (updated.rowCount !== 1) expired();
    };
    if (charge && (s.ended || s.marks.length > previous)) {
      await voiceTransaction(charge.userId, charge.requestId, async (db, debit) => {
        await save(db);
        if (s.ended || !s.state.live) await debit.reverse();
        else await debit.charge(s.marks.length, s.interview
          ? { track: s.scene.track, score: s.state.report?.score } : undefined);
      });
    } else await transaction(save);
    return result;
  } catch (error) {
    // Release only our own lease; a worker crash instead times out naturally.
    await transaction(db => db.query(`update roleplay_sessions set lease_until=null,state=state-'ticket'
      where id=$1 and state->>'ticket'=$2`, [id, ticket])).catch(() => {});
    throw error;
  }
}

// Charges are server-owned. Guided starts never receive a charge, even when a
// provider key is installed. Provider usage is metered independently of replies.
async function spend<T>(s: Session, task: () => Promise<T>) {
  if (!s.charge || !s.state.live || s.state.report || !configured())
    throw new RoleError(409, "Start a live call first.");
  const { userId, requestId } = s.charge;
  const feature = s.interview ? "interview" : "voice";
  await requireDebit(userId, requestId, feature);
  return withSpend({ userId, requestId, feature }, task);
}

async function closeCharge(s: Session) {
  if (!s.charge) return;
  if (!cloudEnabled()) await reverseDebit(s.charge.userId, s.charge.requestId);
  s.charge = undefined;
}

export async function endRole(s: Session) {
  if (cloudEnabled()) {
    s.ended = true;
    return;
  }
  sessions.delete(s.state.id);
  // A disconnect may race a submitted answer. Let the server record a
  // successful evaluation before releasing only the unspent capacity.
  if (s.pending?.turn === s.marks.length) await s.pending.result.catch(() => {});
  await closeCharge(s);
}

async function advance(s: Session, answer: string, sample: boolean) {
  const { state, marks } = s;
  let live = !!s.charge && configured() && !sample;
  let mark: Mark;
  if (s.interview) {
    // A failed interview evaluation stays on the same question, with no
    // learner debit or fabricated local result. Only the learner can retry.
    if (!live) throw new RoleError(409, "An active interview is required.");
    reserve();
    mark = await spend(s, () => interviewMark(s.path, s.scene, state, marks, answer));
  } else if (live) {
    try {
      reserve();
      mark = await spend(s, () => modelMark(s.path, state, s.scene, marks, answer));
    } catch {
      // Never retry automatically or score from an unsupported model quote.
      live = false;
      mark = localMark(s.scene, marks, answer);
    }
  } else {
    mark = localMark(s.scene, marks, answer);
  }
  const turns = state.turns.map((t, i) => i === marks.length ? { ...t, answer } : t);
  const updated = [...marks, mark];
  const done = updated.length === s.scene.stages.length;
  if (!done) {
    const prompt = s.interview
      ? [mark.reaction, s.scene.stages[updated.length].prompt].filter(Boolean).join(" ")
      : nextPrompt(s.scene, updated);
    turns.push({ prompt });
  }
  const report = !done ? undefined : s.interview
    ? interviewReport(s.scene, updated) : gapReport(s.scene, updated);
  if (report && live && s.charge) {
    report.feedbackTicket = feedbackTicket(s.charge.userId, s.path.language, report.coaching || report.next,
      s.interview ? {
        kind: "interview", skill: s.path.skill, track: s.path.interview, alternate: s.scene.alternate,
      } : {
        kind: "readiness", skill: s.path.skill, lesson: s.path.lesson,
        reversed: updated[0].stage === 1,
        retries: [!updated[0].passed[5], !updated[1].passed[5]],
        hasCoaching: !!report.coaching, ...gapReferences(updated, report.criteria),
      });
  }
  const accurate = s.interview ? mark.passed[0] && mark.passed[1] : mark.passed[5];
  const result: RoleState = {
    ...state, turns, live, report,
    mood: !accurate ? "skeptical" :
      report && report.score >= 60 ? "satisfied" : "interested",
    samples: done || s.interview ? [] : examples(s.scene, updated),
  };
  if (live && s.charge) {
    if (!cloudEnabled()) await chargeVoiceQuestion(s.charge.userId, s.charge.requestId, updated.length,
      s.interview ? { track: s.scene.track, score: report?.score } : undefined);
    if (done) s.charge = undefined;
  } else await closeCharge(s);
  if (!cloudEnabled() && !sessions.has(state.id)) throw new RoleError(410, "This call has ended.");
  s.marks = updated;
  s.state = result;
  s.lastRecording = undefined;
  return result;
}

export function reply(s: Session, turn: number, text: string, sample = false) {
  if (turn === s.marks.length - 1 && s.state.turns[turn]?.answer === text)
    return Promise.resolve(s.state);
  const last = s.pending;
  if (last && last.turn === turn && last.answer === text) return last.result;
  if (turn !== s.marks.length || s.state.report || last?.turn === turn)
    throw new RoleError(409, "This turn has already changed.");
  if (sample && !s.state.samples.includes(text))
    throw new RoleError(422, "Choose one of the displayed replies.");
  const guided = sample || s.state.samples.includes(text);
  const result = advance(s, text, guided).catch(error => {
    if (s.interview && s.pending?.turn === turn) s.pending = undefined;
    throw error;
  });
  s.pending = { turn, answer: text, result };
  return result;
}

export async function hearRole(s: Session, turn: number) {
  const text = s.state.turns[turn]?.prompt;
  if (!text) throw new RoleError(409, "Wait for the question first.");
  const language = s.path.language;
  const settings: PodcastTurn = {
    // Read the local prices aloud as words. Keep the original transcript
    // visible, including the exact plan names, amounts and currency.
    text: language === "bn" ? text
      .replaceAll("₹২০০", "দুশো টাকা")
      .replaceAll("₹৪৫০", "চারশো পঞ্চাশ টাকা")
      .replaceAll("৩৫টি", "পঁয়ত্রিশটা")
      .replaceAll("Pro-তে", "প্রোতে")
      .replaceAll("Basic-এ", "বেসিকে") : text,
    speaker: voices[language][Number(s.state.partner === "Sayan")],
    model: "bulbul:v4-flash",
    output_audio_codec: "wav",
    language_code: (language === "hinglish" ? "hi" : language) + "-IN",
    speech_sample_rate: 24_000,
    pace: 1,
    temperature: 0.5,
  };
  // A reaction may paraphrase personal details. Only the fixed, authored
  // branch goes through the shared line cache.
  const existing = s.privateAudio.get(turn);
  if (existing) return existing;
  const authored = turn === 0 || !s.marks[turn - 1]?.reaction;
  // Read-only replays in guided mode, for past questions and after feedback.
  if (!s.charge || s.state.report || turn !== s.marks.length) {
    if (authored) return fixedPromptAudio(settings, false);
    throw new RoleError(503, "Voice playback is unavailable for this turn.");
  }
  const audio = spend(s, async () => {
    if (authored) return fixedPromptAudio(settings, true);
    if (s.voiced === turn) throw new RoleError(409, "This reply was already played.");
    reserve();
    const bytes = await voicePodcastTurn(settings);
    validateTurn(bytes);
    s.voiced = turn;
    return bytes;
  }).catch((error) => {
    s.privateAudio.delete(turn);
    throw error;
  });
  s.privateAudio.set(turn, audio);
  return audio;
}

export async function hearLearner(s: Session, audio: File) {
  if (!s.charge || !configured() || s.state.report || s.pending?.turn === s.marks.length)
    throw new RoleError(409, "Start a live turn before recording.");
  if (audio.type !== "audio/wav" || audio.size > 2_097_152)
    throw new RoleError(422, "Use a WAV recording.");
  const bytes = await audio.arrayBuffer();
  const feature = s.interview ? "interview" : "voice";
  if (!validRecording(bytes, callSeconds[feature]))
    throw new RoleError(422, "Record up to " + callSeconds[feature] + " seconds of speech.");
  const digest = createHash("sha256").update(new Uint8Array(bytes)).digest("hex");
  if (s.lastRecording?.digest === digest) return s.lastRecording.result;
  reserve();
  const language = s.path.language;
  const form = new FormData();
  form.set("file", audio, "answer.wav");
  form.set("model", "saaras:v4");
  form.set("mode", language === "hinglish" ? "codemix" : "transcribe");
  form.set("language_code", language === "hinglish" ? "unknown" : language + "-IN");
  const result = spend(s, () => request(
    "/speech-to-text",
    form,
    z.object({ transcript: z.string().trim().max(answerLength[feature]) }),
  )).then(({ transcript }) => {
    if (!transcript) throw new RoleError(422, "No speech detected. Try again or type your answer.");
    return transcript;
  }).catch((error) => {
    if (s.lastRecording?.digest === digest) s.lastRecording = undefined;
    throw error;
  });
  s.lastRecording = { digest, result };
  return result;
}
