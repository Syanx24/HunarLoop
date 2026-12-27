import "server-only";
import { transaction, type Db } from "./postgres";

// The upload-restricted deployment keeps authored audio in its private schema.
// The database has a hard limit for these writes, independent of the API cap.
const capacity = 128 * 1024 * 1024;
const maxClip = 1_505_536;
const maxClipKey = /^postgres\/(line|mp3)-[a-f0-9]{64}$/;
export function postgresMedia() {
  return process.env.HUNARLOOP_MEDIA_BACKEND === "postgres";
}

async function allocated(db:Db) {
  const {rows:[row]} = await db.query<{bytes:string;leases:string}>(`
    select coalesce(sum(octet_length(audio)),0) as bytes,
      (select count(*) from pending_lines where expires_at > now() and id like '%.wav') as leases
    from shared_audio`);
  return {used:Number(row.bytes),held:Number(row.leases)*maxClip};
}

// The caller owns an unexpired line lease. Include other workers before billing.
export async function checkSpace(db:Db) {
  if (!postgresMedia()) return;
  const {used,held}=await allocated(db);
  if (used + Math.max(held,maxClip)>capacity) throw new Error("Shared audio cache full.");
}

export async function writeSharedAudio(publicId:string, audio:Buffer) {
  if(!maxClipKey.test(publicId)) throw new Error("Invalid shared asset.");
  await transaction(async db=>{
    await db.query("lock table shared_audio in share row exclusive mode");
    const {used,held}=await allocated(db);
    const allowance=publicId.startsWith("postgres/mp3-") ? held : 0;
    if(used+allowance+audio.length>capacity) throw new Error("Shared audio cache full.");
    await db.query("insert into shared_audio(public_id,audio) values($1,$2) on conflict do nothing",
      [publicId,audio]);
    const {rows}=await db.query("select 1 from shared_audio where public_id=$1 and audio=$2",[publicId,audio]);
    if(!rows.length) throw new Error("Conflicting shared asset.");
  });
}

export async function readSharedAudio(publicId:string,limit:number) {
  if(!maxClipKey.test(publicId)) throw new Error("Invalid shared asset.");
  const {rows}=await transaction(db=>db.query<{audio:Uint8Array}>(
    "select audio from shared_audio where public_id=$1 and octet_length(audio)<=$2",[publicId,limit]));
  if (!rows[0]) throw new Error("Shared audio unavailable.");
  return Buffer.from(rows[0].audio);
}
