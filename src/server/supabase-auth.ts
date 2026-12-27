import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { z } from "zod";
import { AccountError, action } from "./account-rules";
import { sessionSeconds } from "./local-accounts";

type Credentials = Extract<z.infer<typeof action>, {action:"login"|"signup"}>;
const verifiedClaims = z.object({sub:z.uuid(),session_id:z.uuid(),role:z.literal("authenticated")});

async function serverAuth() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url) || !key)
    throw new Error("Configure Supabase Auth.");
  const jar = await cookies();
  return createServerClient(url, key, {
    cookieOptions: {name:"hl-cloud"},
    cookies: {
      encode:"tokens-only",
      getAll: () => jar.getAll(),
      setAll(items) {
        for (const {name,value,options} of items) {
          jar.set(name,value,{
            ...options, httpOnly:true, sameSite:"strict", path:"/api",
            secure: process.env.VERCEL === "1" || !!process.env.HUNARLOOP_ORIGIN,
            maxAge:options.maxAge === 0 ? 0 : sessionSeconds,
          });
        }
      },
    },
  }).auth;
}

export async function identity(marker?:string) {
  if (!z.uuid().safeParse(marker).success) return null;
  const auth = await serverAuth();
  const {data,error} = await auth.getClaims();
  if (error) return null;
  const claims = verifiedClaims.safeParse(data?.claims);
  return claims.success && claims.data.session_id === marker ? claims.data : null;
}

export async function authenticate(input:Credentials) {
  const auth = await serverAuth();
  const {email,password} = input;
  const {data,error} = input.action === "signup" ?
    await auth.signUp({email,password,options:{data:{hunarloop:{
      name:input.name,role:input.role,goal:input.goal,skill:input.skill,language:input.language,
    }}}}) : await auth.signInWithPassword({email,password});
  if (error?.status === 429)
    throw new AccountError(429,"Too many attempts. Please try again in a minute.");
  if (error?.code === "email_not_confirmed" || (!error && !data.session))
    throw new AccountError(403,"Confirm your email, then log in.");
  if (error || !data.session || !data.user) {
    if (input.action === "signup" || (error?.status ?? 500) >= 500)
      throw new AccountError(503,"Account unavailable.");
    throw new AccountError(401,"Incorrect email or password.");
  }
  const validated = await auth.getClaims(data.session.access_token);
  const claims = verifiedClaims.safeParse(validated.data?.claims);
  if (validated.error || !claims.success || claims.data.sub !== data.user.id)
    throw new AccountError(401,"Please sign in again.");
  return {...claims.data,metadata:data.user.user_metadata.hunarloop as unknown};
}

export async function signOut() {
  const auth = await serverAuth();
  await auth.signOut({scope:"local"});
}
