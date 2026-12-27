-- HunarLoop 02 | Private application tables. Apply once after accounts and profiles.
-- Supabase Auth manages identities. The app server owns all writes.
begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog, hunarloop;

do $guard$
begin
  if has_schema_privilege('anon','hunarloop','usage')
    or has_schema_privilege('authenticated','hunarloop','usage')
    or (select count(*) from pg_tables where schemaname='hunarloop') <> 2
    or (select count(*) from pg_tables where schemaname='hunarloop'
        and tablename in ('accounts','profiles') and rowsecurity) <> 2
  then raise exception 'Expected a private HunarLoop schema with just the two RLS base tables';
  end if;
end
$guard$;

alter table hunarloop.accounts add column blocked boolean not null default false;
alter table hunarloop.profiles
  add column skill text,
  add column language text,
  add constraint profile_path check (
    (skill is null and language is null) or
    (skill is not null and language is not null and ((skill='dsa' and language in ('c','cpp','java','python'))
      or (skill='aiml' and language='python')
      or (skill='communication' and language='en')
      or (skill='sales' and language in ('en','hinglish','bn','ta','te','mr','hi','gu','kn','ml'))))
  );

-- Progress is separate for each account and course variant. Days use Indian local dates.
create table hunarloop.lesson_progress (
  account_id text not null references hunarloop.accounts(account_id) on delete cascade,
  skill text not null, language text not null,
  completed smallint not null default 0 check (completed between 0 and 6),
  ready_for_practice boolean not null default false,
  primary key (account_id, skill, language),
  check (completed < 6 or not ready_for_practice),
  check ((skill='dsa' and language in ('c','cpp','java','python'))
      or (skill='aiml' and language='python')
      or (skill='communication' and language='en')
      or (skill='sales' and language in ('en','hinglish','bn','ta','te','mr','hi','gu','kn','ml')))
);
create table hunarloop.activities (
  account_id text not null, skill text not null, language text not null,
  step smallint not null check (step between 0 and 23),
  passed boolean not null default false, review boolean not null default false,
  skipped boolean not null default false,
  score smallint check (score between 0 and 100),
  primary key (account_id, skill, language, step),
  foreign key (account_id, skill, language)
    references hunarloop.lesson_progress(account_id, skill, language)
    on delete cascade deferrable initially deferred,
  check (not skipped or (not passed and score is null))
);
create table hunarloop.practice_days (
  account_id text not null references hunarloop.accounts(account_id) on delete cascade,
  day date not null default ((now() at time zone 'Asia/Kolkata')::date),
  primary key (account_id, day)
);

-- LoopCredits: derive balances by summing signed ledger entries.
create table hunarloop.ledger (
  id bigint generated always as identity primary key,
  account_id text not null references hunarloop.accounts(account_id) on delete cascade,
  event text not null, at_time timestamptz not null default now(),
  kind text not null check (kind in ('signup','daily','judge','mock','admin','voice','evaluation','interview','refund')),
  free integer not null default 0, mock integer not null default 0, judge integer not null default 0,
  unique (account_id, event),
  check (kind <> 'signup' or (free=20 and mock=0 and judge=0)),
  check (kind not in ('mock','admin') or (mock between 1 and 10 and free=0 and judge=0))
);
create index ledger_account on hunarloop.ledger(account_id, id);
create unique index one_signup on hunarloop.ledger(account_id) where kind='signup';
create table hunarloop.welcome_notices (
  account_id text primary key references hunarloop.accounts(account_id) on delete cascade,
  claimed_at timestamptz
);
create table hunarloop.topups (
  account_id text not null references hunarloop.accounts(account_id) on delete cascade,
  request_id uuid not null,
  amount smallint not null check (amount between 1 and 10),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '24 hours'),
  status text not null default 'pending' check (status in ('pending','approved','declined','expired')),
  reviewed_at timestamptz,
  reviewer text references hunarloop.accounts(account_id) on delete set null,
  primary key (account_id, request_id),
  check (expires_at > created_at)
);
create unique index one_pending_topup on hunarloop.topups(account_id) where status='pending';
create index topup_queue on hunarloop.topups(status,created_at);
create index topup_reviewer on hunarloop.topups(reviewer);
create table hunarloop.debits (
  account_id text not null references hunarloop.accounts(account_id) on delete cascade,
  request_id text not null check (request_id ~ '^[a-zA-Z0-9._:-]{1,128}$'),
  feature text not null check (feature in ('voice','evaluation','interview')),
  status text not null check (status in ('held','calling','done','reversed')),
  free integer not null default 0 check (free>=0), mock integer not null default 0 check (mock>=0),
  judge integer not null default 0 check (judge>=0),
  expires_at timestamptz not null,
  calls integer not null default 0 check (calls>=0),
  replay boolean not null default false,
  primary key (account_id,request_id)
);
create index debit_expiry on hunarloop.debits(expires_at) where status in ('held','calling');
create table hunarloop.interview_results (
  account_id text not null references hunarloop.accounts(account_id) on delete cascade,
  track text not null, attempts integer not null check (attempts>0),
  score smallint not null check (score between 0 and 100),
  primary key (account_id,track)
);
-- Amounts in millionths of a rupee. Include unsettled reservations in budget totals.
create table hunarloop.settings (
  id smallint primary key default 1 check (id=1),
  enabled boolean not null default false,
  cap_micros bigint not null default 0 check (cap_micros between 0 and 1000000000000)
);
insert into hunarloop.settings(id) values (1);
create table hunarloop.spend (
  id uuid primary key default gen_random_uuid(),
  account_id text references hunarloop.accounts(account_id) on delete set null,
  feature text not null check (feature in ('voice','evaluation','interview','podcast')),
  request_id text, day date not null default ((now() at time zone 'Asia/Kolkata')::date),
  amount_micros bigint not null check (amount_micros between 0 and 1000000000000),
  settled boolean not null default false, created_at timestamptz not null default now(),
  check ((feature='podcast')=(request_id is null))
);
create index spend_day on hunarloop.spend(day,feature);
create index spend_account on hunarloop.spend(account_id,day,request_id);
create table hunarloop.savings (
  day date primary key,
  amount_micros bigint not null default 0 check (amount_micros>=0),
  hits bigint not null default 0 check (hits>=0)
);

-- Support: store cookie digests only. Guest ticket ownership survives session expiry.
create table hunarloop.guest_sessions (
  owner text primary key check (owner ~ '^guest:[0-9a-f]{64}$'),
  expires_at timestamptz not null default (now()+interval '30 days')
);
create index guest_expiry on hunarloop.guest_sessions(expires_at);
create table hunarloop.tickets (
  id bigint generated always as identity primary key,
  owner text not null, request_id uuid not null,
  account_id text references hunarloop.accounts(account_id) on delete cascade,
  email text check (char_length(email)<=254),
  skill text, language text, locale text not null check (locale in ('en','hinglish','bn','ta','te','mr','hi','gu','kn','ml')),
  step smallint check (step between 0 and 23),
  lesson smallint check (lesson between 0 and 5),
  interview boolean not null default false,
  error_code text check (error_code in ('lesson_load','progress_save','podcast_load','podcast_playback',
    'voice_start','voice_audio','voice_connection','microphone','feedback')),
  category text not null check (category in ('podcast','voice','lesson','credits','account','bug','suggestion','other')),
  description text not null check (char_length(btrim(description)) between 1 and 1500),
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  last_reply bigint not null default 0, seen bigint not null default 0,
  unique(owner,request_id),
  check ((account_id is null and owner ~ '^guest:[0-9a-f]{64}$') or
         (account_id is not null and owner=account_id)),
  check (seen between 0 and last_reply)
);
create index owner_tickets on hunarloop.tickets(owner,id);
create index account_tickets on hunarloop.tickets(account_id);
create index ticket_status on hunarloop.tickets(status,id);
create index ticket_category on hunarloop.tickets(category,id);
create index ticket_time on hunarloop.tickets(created_at);
create table hunarloop.updates (
  id bigint generated always as identity primary key,
  ticket_id bigint not null references hunarloop.tickets(id) on delete cascade,
  actor text references hunarloop.accounts(account_id) on delete set null,
  request_id uuid not null,
  status text not null check (status in ('open','in_progress','resolved')),
  reply text check (char_length(btrim(reply)) between 1 and 1500),
  created_at timestamptz not null default now(), unique(actor,request_id)
);
create index ticket_updates on hunarloop.updates(ticket_id,id);

-- Shared scripted media only. Cloudinary asset references are versioned.
-- Preserve raw timing JSON because the episode checksum includes its exact bytes.
create table hunarloop.podcast_lines (
  id text primary key check (id ~ '^[0-9a-f]{64}$'),
  public_id text not null unique, version bigint not null check (version>0),
  checksum text not null check (checksum ~ '^[0-9a-f]{64}$'),
  locale text check (locale in ('en','hinglish','bn','ta','te','mr','hi','gu','kn','ml')), voice text,
  created_at timestamptz not null default now()
);
create table hunarloop.podcast_mp3 (
  id text primary key check (id ~ '^[0-9a-f]{64}$'),
  public_id text not null unique, version bigint not null check (version>0),
  checksum text not null check (checksum ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
create table hunarloop.episodes (
  id text primary key check (id ~ '^[0-9a-f]{64}$'),
  public_id text not null unique, version bigint not null check (version>0),
  timing text not null check (jsonb_typeof(timing::jsonb)='object'
    and timing::jsonb ?& array['cues','duration']),
  checksum text not null check (checksum ~ '^[0-9a-f]{64}$'),
  mp3_id text references hunarloop.podcast_mp3(id) on delete set null,
  created_at timestamptz not null default now()
);
create index episode_mp3 on hunarloop.episodes(mp3_id);
create table hunarloop.episode_lines (
  episode_id text not null references hunarloop.episodes(id) on delete cascade,
  position smallint not null check (position>=0),
  line_id text not null references hunarloop.podcast_lines(id),
  primary key (episode_id,position)
);
create index episode_line_ref on hunarloop.episode_lines(line_id);
create table hunarloop.pending_lines (
  id text primary key, owner uuid not null, expires_at timestamptz not null
);
create index line_lease_expiry on hunarloop.pending_lines(expires_at);

-- Ephemeral practice metadata. No recordings, raw session cookies or transcript columns.
create table hunarloop.roleplay_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_digest text not null check (owner_digest ~ '^[0-9a-f]{64}$'),
  account_id text references hunarloop.accounts(account_id) on delete cascade,
  request_id text,
  skill text not null, locale text not null check (locale in ('en','hinglish','bn','ta','te','mr','hi','gu','kn','ml')),
  lesson smallint check (lesson between 0 and 5), interview_track text,
  turn smallint not null default 0 check (turn>=0),
  state jsonb not null default '{}'::jsonb check (jsonb_typeof(state)='object'),
  lease_until timestamptz, expires_at timestamptz not null default (now()+interval '20 minutes'),
  unique (account_id,request_id),
  check (request_id is null or account_id is not null),
  check ((lesson is not null and interview_track is null and skill in ('communication','sales'))
      or (lesson is null and interview_track is not null and ((skill='dsa' and interview_track in ('c','cpp','java','python'))
      or (skill='aiml' and interview_track='python')
      or (skill='communication' and interview_track='en')
      or (skill='sales' and interview_track in ('en','hinglish','bn','ta','te','mr','hi','gu','kn','ml'))))),
  check (skill<>'communication' or locale='en')
);
create index roleplay_expiry on hunarloop.roleplay_sessions(expires_at);
create table hunarloop.evaluation_attempts (
  account_id text not null references hunarloop.accounts(account_id) on delete cascade,
  request_id uuid not null,
  locale text not null check (locale in ('en','hinglish','bn','ta','te','mr','hi','gu','kn','ml')),
  state text not null default 'ready' check (state in ('ready','held','finished','closed')),
  fingerprints jsonb not null default '{}'::jsonb check (jsonb_typeof(fingerprints)='object'),
  lease_until timestamptz,
  expires_at timestamptz not null default (now()+interval '15 minutes'),
  primary key (account_id,request_id)
);
create index evaluation_expiry on hunarloop.evaluation_attempts(expires_at);
create table hunarloop.rate_buckets (
  scope text not null, bucket_key text not null, hits integer not null check (hits>=0),
  expires_at timestamptz not null, primary key(scope,bucket_key)
);
create index bucket_expiry on hunarloop.rate_buckets(expires_at);

-- No direct browser access. Keep all DDL and the disabled budget in one transaction.
alter table hunarloop.lesson_progress enable row level security;
alter table hunarloop.activities enable row level security;
alter table hunarloop.practice_days enable row level security;
alter table hunarloop.ledger enable row level security;
alter table hunarloop.welcome_notices enable row level security;
alter table hunarloop.topups enable row level security;
alter table hunarloop.debits enable row level security;
alter table hunarloop.interview_results enable row level security;
alter table hunarloop.settings enable row level security;
alter table hunarloop.spend enable row level security;
alter table hunarloop.savings enable row level security;
alter table hunarloop.guest_sessions enable row level security;
alter table hunarloop.tickets enable row level security;
alter table hunarloop.updates enable row level security;
alter table hunarloop.podcast_lines enable row level security;
alter table hunarloop.podcast_mp3 enable row level security;
alter table hunarloop.episodes enable row level security;
alter table hunarloop.episode_lines enable row level security;
alter table hunarloop.pending_lines enable row level security;
alter table hunarloop.roleplay_sessions enable row level security;
alter table hunarloop.evaluation_attempts enable row level security;
alter table hunarloop.rate_buckets enable row level security;

do $verify$
begin
  if (select count(*) from pg_tables where schemaname='hunarloop' and rowsecurity) <> 24
    or not exists (select 1 from hunarloop.settings where id=1 and not enabled and cap_micros=0)
    or exists (select 1 from pg_tables where schemaname='hunarloop'
      and (has_table_privilege('anon',format('%I.%I',schemaname,tablename),'select,insert,update,delete')
        or has_table_privilege('authenticated',format('%I.%I',schemaname,tablename),'select,insert,update,delete')))
  then raise exception 'HunarLoop pre-commit checks failed';
  end if;
end
$verify$;
commit;

select count(*) as tables, count(*) filter(where rowsecurity) as rls_enabled,
   count(*) filter(where has_table_privilege('anon',format('%I.%I',schemaname,tablename),'select,insert,update,delete')
      or has_table_privilege('authenticated',format('%I.%I',schemaname,tablename),'select,insert,update,delete')) as browser_grants,
   (select enabled from hunarloop.settings where id=1) as paid_calls_enabled,
   (select cap_micros from hunarloop.settings where id=1) as daily_cap_micros
from pg_tables where schemaname='hunarloop';
