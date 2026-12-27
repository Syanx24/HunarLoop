-- Baseline already applied to the private HunarLoop project.
begin;
create schema hunarloop;
revoke all on schema hunarloop from public,anon,authenticated;
create table hunarloop.accounts (
  account_id text primary key default replace(gen_random_uuid()::text,'-',''),
  auth_user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint valid_account_id check(account_id ~ '^[0-9a-f]{32}$')
);
create table hunarloop.profiles (
  account_id text primary key references hunarloop.accounts(account_id) on delete cascade,
  display_name text not null check(length(trim(display_name))>0),
  about_you text, learning_goal text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table hunarloop.accounts enable row level security;
alter table hunarloop.profiles enable row level security;
revoke all on all tables in schema hunarloop from public,anon,authenticated;
commit;
