import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import type { Db } from "./postgres";

// Isolated Postgres with Supabase's minimum managed identity shape. No network.
export async function testDatabase() {
  const pg = new PGlite();
  await pg.exec(`create role anon; create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key default gen_random_uuid(), email text unique,
      email_confirmed_at timestamptz, banned_until timestamptz, deleted_at timestamptz);
    create table auth.sessions(id uuid primary key, user_id uuid references auth.users(id) on delete cascade, created_at timestamptz default now());`);
  const migrations = await readdir("supabase/migrations");
  for (const file of migrations.filter(name => name.endsWith(".sql")).sort()) {
    await pg.exec(await readFile("supabase/migrations/" + file, "utf8"));
  }
  async function transaction<T>(work:(db:Db)=>Promise<T>):Promise<T> {
    return pg.transaction(async tx=>{
      await tx.exec("set local search_path=pg_catalog,hunarloop");
      const db:Db={async query<R>(sql:string, values?:unknown[]){
        const res=await tx.query<R>(sql,values);
        return {rows:res.rows,rowCount:res.affectedRows ?? res.rows.length};
      }};
      return work(db);
    });
  }
  async function seedAccount(id:string) {
    await transaction(async db=>{
      await db.query(`with created as (
        insert into auth.users(email,email_confirmed_at) values($1::text || '@example.test',now()) returning id
      ) insert into accounts(account_id,auth_user_id) select $1,id from created`,[id]);
    });
  }
  return {transaction,seedAccount,close:()=>pg.close()};
}
