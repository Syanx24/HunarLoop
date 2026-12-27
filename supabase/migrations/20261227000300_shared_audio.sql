-- Only reusable lesson audio and scripted opening prompts belong here.
-- A mix can be rebuilt from its component clips. Store no duplicate mixed WAV.
begin;
set local lock_timeout = '5s';
create table hunarloop.shared_audio (
  public_id text primary key check (public_id ~ '^postgres/(line|mp3)-[a-f0-9]{64}$'),
  audio bytea not null check (octet_length(audio) between 1 and 1953408),
  created_at timestamptz not null default now()
);
alter table hunarloop.shared_audio enable row level security;
revoke all on hunarloop.shared_audio from public, anon, authenticated;
commit;
