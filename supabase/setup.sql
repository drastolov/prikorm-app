-- Run in Supabase SQL Editor after backing up the existing database.
-- Browser clients receive no access. Vercel functions use service_role only.
create table if not exists public.prikorm_diaries (
 owner_id text primary key, data jsonb not null,
 revision bigint not null default 1, updated_at timestamptz not null default now()
);
create table if not exists public.prikorm_members (
 user_id text primary key, owner_id text not null
);
create table if not exists public.prikorm_invites (
 owner_id text primary key, token_hash text unique not null, expires_at timestamptz not null
);
alter table public.prikorm_diaries enable row level security;
alter table public.prikorm_members enable row level security;
alter table public.prikorm_invites enable row level security;
revoke all on public.prikorm_diaries, public.prikorm_members, public.prikorm_invites from anon, authenticated;
grant all on public.prikorm_diaries, public.prikorm_members, public.prikorm_invites to service_role;
create or replace function public.prikorm_save(p_owner text,p_revision bigint,p_data jsonb)
returns bigint language plpgsql security invoker set search_path=public as $$
declare v bigint;
begin
 if p_revision=0 then
   insert into prikorm_diaries(owner_id,data,revision) values(p_owner,p_data,1)
   on conflict do nothing returning revision into v;
 else
   update prikorm_diaries set data=p_data,revision=revision+1,updated_at=now()
   where owner_id=p_owner and revision=p_revision returning revision into v;
 end if;
 return v;
end $$;
create or replace function public.prikorm_join(p_user text,p_hash text)
returns boolean language plpgsql security invoker set search_path=public as $$
declare target text;
begin
 -- Serialize join operations so reciprocal invitations cannot create a cycle.
 perform pg_advisory_xact_lock(917356);
 select owner_id into target from prikorm_invites
 where token_hash=p_hash and expires_at>now() for update;
 if target is null or target=p_user then return false; end if;
 if exists(select 1 from prikorm_members where user_id=target)
 or exists(select 1 from prikorm_members where owner_id=p_user) then return false; end if;
 insert into prikorm_members(user_id,owner_id) values(p_user,target)
 on conflict(user_id) do update set owner_id=excluded.owner_id;
 delete from prikorm_invites where owner_id=target;
 return true;
end $$;
revoke all on function public.prikorm_save(text,bigint,jsonb) from public, anon, authenticated;
revoke all on function public.prikorm_join(text,text) from public, anon, authenticated;
grant execute on function public.prikorm_save(text,bigint,jsonb) to service_role;
grant execute on function public.prikorm_join(text,text) to service_role;
-- IMPORTANT: remove old browser access to the legacy table too (if it exists).
do $$ begin
 if to_regclass('public.user_data') is not null then
   execute 'alter table public.user_data enable row level security';
   execute 'revoke all on public.user_data from anon, authenticated';
 end if;
end $$;
