import "server-only";
import { z } from "zod";
import { activitiesPerLesson, canOpenActivity, position, isVoiceStep, milestoneSize, type Profile } from "@/lib/profile";
import { AccountError, action, details, validTrack, profile } from "./account-rules";
import { isCreditAdmin } from "./admin-access";
import { identity, authenticate, signOut } from "./supabase-auth";
import { transaction, type Db } from "./postgres";
import { journeyFromRows } from "./progress";

type Identity = NonNullable<Awaited<ReturnType<typeof identity>>>;
type Input = z.infer<typeof action>;
type Result = { profile: Profile | null; token?: string | null };
const initial = z.object(details).omit({email:true}).refine(validTrack);

// The browser's session marker alone conveys no authority. Check both a verified
// Supabase token and its live Auth session, including revocation after a block.
async function verified(db:Db, user:Identity) {
  const {rows} = await db.query<{email:string}>(`
    select u.email from auth.users u join auth.sessions s on s.user_id=u.id
    where u.id=$1 and s.id=$2 and s.created_at>now()-interval '7 days'
      and u.email_confirmed_at is not null and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=now())
      and not exists (select 1 from rate_buckets where scope='revoked'
        and bucket_key=s.id::text and expires_at>now())`,[user.sub,user.session_id]);
  return rows[0]?.email;
}

async function readProfile(db:Db, user:Identity, email:string, lock=false):Promise<Profile|null> {
  const {rows:[row]} = await db.query<{account_id:string}>(`
    select a.account_id, p.display_name as name, p.about_you as role, p.learning_goal as goal,
      p.language,p.skill,coalesce(l.completed,0) as completed,
      (coalesce(l.ready_for_practice,false))::int as "readyForPractice"
    from accounts a join profiles p using(account_id)
    left join lesson_progress l using(account_id,skill,language)
    where a.auth_user_id=$1 and not a.blocked`+(lock ? " for update of a,p" : ""), [user.sub]);
  if (!row) return null;
  const id = row.account_id;
  const learner = {...profile.parse({...row,email}),accountId:id};
  const activities = await db.query(`
    select step,passed,review,score,skipped from activities
    where account_id=$1 and skill=$2 and language=$3 order by step`,[id,learner.skill,learner.language]);
  const days = await db.query<{age:number}>(`
    select (now() at time zone 'Asia/Kolkata')::date-day as age
    from practice_days where account_id=$1 order by day desc`, [id]);
  const offset = days.rows[0]?.age === 1 ? 1 : 0;
  let streak = 0;
  for(const {age} of days.rows) {
    if(age !== streak + offset) break;
    streak++;
  }
  const result = journeyFromRows(learner, activities.rows, streak);
  return isCreditAdmin(id) ? {...result,admin:true} : result;
}

export async function currentProfile(token?:string) {
  const user = await identity(token);
  if (!user) return null;
  return transaction(async db=>{
    const email = await verified(db,user);
    return email ? readProfile(db,user,email) : null;
  });
}

async function provision(user:Identity, metadata:unknown) {
  return transaction(async db=>{
    const email = await verified(db,user);
    if(!email) throw new AccountError(401,"Please sign in again.");
    const {rows} = await db.query<{account_id:string}>(
      "insert into accounts(auth_user_id) values($1) on conflict(auth_user_id) do nothing returning account_id",[user.sub]);
    if(rows.length) {
      // Only onboarding fields are allowed. Never import privileges or progress from metadata.
      const parsed = initial.safeParse(metadata);
      if(!parsed.success) throw new AccountError(422,"Check your details and try again.");
      const p=parsed.data;
      await db.query(`insert into profiles(account_id,display_name,about_you,learning_goal,skill,language)
        values($1,$2,$3,$4,$5,$6)`,[rows[0].account_id,p.name,p.role,p.goal,p.skill,p.language]);
    }
    const profile = await readProfile(db,user,email);
    if (!profile) throw new AccountError(403,"This account is blocked. Contact the administrator.");
    return {profile,token:user.session_id};
  });
}

async function record(db:Db, current:Profile, input:Extract<Input,{action:"activity"}>) {
  const {step,result,score,skill,language} = input;
  const cursor = position(current);
  if(!canOpenActivity(current,step)) throw new AccountError(409,"Complete the previous activity first.");
  if(result === "skip") {
    if(score !== undefined || (step % milestoneSize !== 2 && !isVoiceStep(skill,step)))
      throw new AccountError(422,"Only optional audio and live activities can be skipped.");
    if(step < cursor) return;
  }
  if(step>cursor) return;
  const path=[current.accountId,skill,language];
  const pass=result==="pass";
  await db.query(`insert into lesson_progress(account_id,skill,language) values($1,$2,$3)
    on conflict do nothing`,path);
  await db.query(`insert into activities(account_id,skill,language,step,passed,review,score,skipped)
    values($1,$2,$3,$4,$5,$6,$7,$8)
    on conflict(account_id,skill,language,step) do update set
      passed=activities.passed or excluded.passed,
      skipped=not excluded.passed and (activities.skipped or excluded.skipped),
      review=excluded.review or (excluded.step >= $9 and activities.review),
      score=case when excluded.skipped or (activities.skipped and not excluded.passed)
        then null else coalesce(excluded.score,activities.score) end`,
      [...path,step,pass,result==="miss",score??null,result==="skip",cursor]);
  if(pass) await db.query("insert into practice_days(account_id) values($1) on conflict do nothing",[current.accountId]);
  if(step===cursor && result!=="miss") {
    const next=cursor+1;
    await db.query(`update lesson_progress set completed=$4,ready_for_practice=$5
      where account_id=$1 and skill=$2 and language=$3`,
      [...path,Math.floor(next/activitiesPerLesson),next%activitiesPerLesson===3]);
  }
}

export async function changeAccount(value:unknown,token?:string):Promise<Result> {
  const parsed=action.safeParse(value);
  if(!parsed.success) throw new AccountError(422,"Check your details and try again.");
  const input=parsed.data;
  if(input.action==="logout") {
    await signOut();
    return {profile:null,token:null};
  }
  if(input.action==="signup" || input.action==="login") {
    const user=await authenticate(input);
    return provision(user,user.metadata);
  }
  const user=await identity(token);
  if(!user) throw new AccountError(401,"Please sign in again.");
  return transaction(async db=>{
    await db.query("select account_id from accounts where auth_user_id=$1 for update",[user.sub]);
    const email=await verified(db,user);
    const current=email && await readProfile(db,user,email,true);
    if(!current) throw new AccountError(401,"Please sign in again.");
    const id=current.accountId;
    if(input.action==="editProfile") {
      await db.query(`update profiles set display_name=$2,about_you=$3,learning_goal=$4,
        updated_at=now() where account_id=$1`,[id,input.name,input.role,input.goal]);
    } else if(input.action==="update") {
      const language=input.language??current.language;
      if(!validTrack({skill:input.skill,language})) throw new AccountError(422,"Choose a language for this skill.");
      await db.query("update profiles set skill=$2,language=$3,updated_at=now() where account_id=$1",
        [id,input.skill,language]);
    } else {
      if(current.skill!==input.skill || current.language!==input.language)
        throw new AccountError(409,"Your learning path changed. Reload and try again.");
      if(input.action==="activity") await record(db,current,input);
      else {
        if(current.journey) throw new AccountError(409,"Resume your activity on the new path.");
        if(input.lesson>current.completed) throw new AccountError(409,"Complete the previous lesson first.");
        if(input.lesson<current.completed) return {profile:current};
        const theory=input.action==="theory";
        if(!theory && !current.readyForPractice)
          throw new AccountError(409,"Read or listen to the lesson before practicing.");
        await db.query(`insert into lesson_progress(account_id,skill,language,completed,ready_for_practice)
          values($1,$2,$3,$4,$5) on conflict(account_id,skill,language)
          do update set completed=excluded.completed,ready_for_practice=excluded.ready_for_practice`,
          [id,input.skill,input.language,current.completed+Number(!theory),theory]);
      }
    }
    return {profile:await readProfile(db,user,email)};
  });
}

export async function registeredAccounts() {
  return transaction(async db=>(await db.query<{id:string;name:string;email:string;blocked:boolean}>(`
    select a.account_id as id,p.display_name as name,u.email,a.blocked
    from accounts a join profiles p using(account_id) join auth.users u on u.id=a.auth_user_id
    order by a.created_at`)).rows);
}

export async function setAccountBlocked(id:string,blocked:boolean) {
  return transaction(async db=>{
    const {rows}=await db.query(`update accounts set blocked=$2 where account_id=$1 returning auth_user_id`,[id,blocked]);
    if(!rows.length) return false;
    if(blocked) await db.query(`insert into rate_buckets(scope,bucket_key,hits,expires_at)
      select 'revoked',id::text,1,now()+interval '7 days' from auth.sessions where user_id=$1
      on conflict(scope,bucket_key) do update set expires_at=excluded.expires_at`,[rows[0].auth_user_id]);
    return true;
  });
}
