import { POST } from "@/app/api/account/route";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { testDatabase } from "./test-database";
import { currentProfile, changeAccount, registeredAccounts, setAccountBlocked } from "./account-store";
import { NextRequest } from "next/server";
import { guardRequest } from "./local-request";

vi.mock("server-only",()=>({}));
vi.mock("./postgres",()=>({
  cloudEnabled:()=>true,
  transaction:(...args: Parameters<typeof store.transaction>) => store.transaction(...args),
}));
vi.mock("./supabase-auth",()=>({
  identity:async (token:string) => token===user.session_id ? user : null,
  authenticate:async ()=>user,
  signOut:async ()=>{},
}));

const path = {skill:"sales",language:"bn"};
const user = {
  sub:randomUUID(),session_id:randomUUID(),role:"authenticated",
  metadata:{...path,name:"Sana",role:"student",goal:"job",admin:true,accountId:"ab".repeat(16)},
};
const login = {action:"login",email:"test@example.org",password:"not-a-real-login"};
const change = (input: unknown) => changeAccount(input,user.session_id);
const record = (step:number,result="pass") => change({action:"activity",...path,step,result});
let store:Awaited<ReturnType<typeof testDatabase>>;
beforeAll(async()=>{store=await testDatabase();},90000);
beforeEach(async()=>{
  vi.unstubAllEnvs();
  await store.transaction(async db=>{
    await db.query("truncate auth.users, rate_buckets cascade");
    await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",[user.sub,login.email]);
    await db.query("insert into auth.sessions(id,user_id) values($1,$2)",[user.session_id,user.sub]);
  });
});
afterAll(async()=>{vi.unstubAllEnvs();await store?.close();});

it("provisions a fresh verified account once and preserves edits and separate learning paths",async()=>{
  const first=await change(login);
  const id=first.profile!.accountId!;
  expect(first.profile?.admin).toBeUndefined();
  expect(id).not.toBe(user.metadata.accountId);
  expect(first.token).toBe(user.session_id);
  expect(await currentProfile(randomUUID())).toBeNull();
  await change({action:"editProfile",name:"Rina",role:"working",goal:"work"});
  await expect(record(1)).rejects.toMatchObject({status:409});
  await expect(record(0,"skip")).rejects.toMatchObject({status:422});
  await record(0,"miss");
  await record(0);
  await record(0);
  await record(1);
  await record(2,"skip");
  expect((await change(login)).profile).toMatchObject({accountId:id,name:"Rina",journey:{cursor:3,xp:20,streak:1,skipped:[2]}});
  await record(2);
  await record(3);
  for(const [skill,language] of [["dsa","java"],["aiml","python"],["sales","gu"],["sales","pa"],["sales","od"],["communication","en"]]) {
    expect((await change({action:"update",skill,language})).profile?.journey?.cursor).toBe(0);
    await change({action:"activity",skill,language,step:0,result:"pass"});
  }
  await expect(change({action:"update",skill:"communication",language:"gu"})).rejects.toMatchObject({status:422});
  expect((await change({action:"update",...path})).profile).toMatchObject({completed:1,journey:{cursor:4,xp:40}});
  expect(await registeredAccounts()).toEqual([{name:"Rina",email:login.email,id,blocked:false}]);
});

it("denies unconfirmed, revoked and expired identities and keeps admin test skips from awarding XP",async()=>{
  await store.transaction(db=>db.query("update auth.users set email_confirmed_at=null"));
  await expect(change(login)).rejects.toMatchObject({status:401});
  await store.transaction(db=>db.query("update auth.users set email_confirmed_at=now()"));
  const id=(await change(login)).profile!.accountId!;
  vi.stubEnv("HUNARLOOP_ADMIN_ID",id);
  expect((await record(20)).profile).toMatchObject({admin:true,completed:0});
  expect(await setAccountBlocked(id,true)).toBe(true);
  expect(await currentProfile(user.session_id)).toBeNull();
  await setAccountBlocked(id,false);
  expect(await currentProfile(user.session_id)).toBeNull();
  await store.transaction(async db=>{
    await db.query("truncate rate_buckets");
    await db.query("update auth.sessions set created_at=now()-interval '9 days'");
  });
  expect(await currentProfile(user.session_id)).toBeNull();
});

it("limits Vercel authentication per platform IP, enforcing the configured host and origin",async()=>{
  vi.stubEnv("VERCEL","1");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL","app.example.com");
  const request=(extra:Record<string,string>={})=>new NextRequest("https://app.example.com/api/account",{
    method:"POST",headers:{host:"app.example.com",origin:"https://app.example.com",
      "x-forwarded-proto":"https","x-vercel-forwarded-for":"192.0.2.1",...extra}});
  for(const header of ["host","origin","x-vercel-forwarded-for","x-forwarded-proto"])
    expect((await guardRequest(request({[header]:"untrusted"}),"auth"))?.status).toBe(403);
  for(let i=0;i<8;i++) expect(await guardRequest(request(),"auth")).toBeNull();
  expect((await guardRequest(request({"x-forwarded-for":"192.0.2.2"}),"auth"))?.status).toBe(429);
});

it("replaces only the API-wide session on hosted login and deletes it on logout",async()=>{
  vi.stubEnv("VERCEL","1");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL","app.example.com");
  const post = (data:unknown,marker:string)=>{
    const body = JSON.stringify(data);
    return POST(new NextRequest("https://app.example.com/api/account",{
      method:"POST",body,headers:{host:"app.example.com",origin:"https://app.example.com",
        "x-forwarded-proto":"https","x-vercel-forwarded-for":"192.0.2.1",
        "content-type":"application/json","content-length":String(Buffer.byteLength(body)),
        cookie:"hunarloop_session="+marker},
    }));
  };
  const signedIn = await post(login,randomUUID());
  expect(signedIn.status).toBe(200);
  const marker = signedIn.headers.getSetCookie();
  expect(marker).toHaveLength(1);
  expect(marker[0]).toContain("hunarloop_session="+user.session_id);
  expect(marker[0]).toContain("Path=/api;");
  expect(marker[0]).toContain("Secure");
  const signedOut = await post({action:"logout"},user.session_id);
  const clear = signedOut.headers.getSetCookie();
  expect(clear).toHaveLength(1);
  expect(clear[0]).toContain("Path=/api;");
  expect(clear[0]).toContain("Max-Age=0");
  expect(clear[0]).toContain("1970");
});
