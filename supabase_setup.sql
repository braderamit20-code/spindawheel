
create extension if not exists pgcrypto;

-- PARTICIPANTS
create table public.participants (
 id uuid primary key default gen_random_uuid(),
 number integer unique not null check(number between 1 and 17),
 name text not null,
 created_at timestamptz default now()
);

-- CODES
create table public.access_codes (
 id uuid primary key default gen_random_uuid(),
 code text unique not null,
 claim_token uuid unique not null,
 participant_id uuid unique references public.participants(id),
 spun_at timestamptz,
 created_at timestamptz default now()
);

alter table public.participants enable row level security;
alter table public.access_codes enable row level security;

revoke all on public.participants from anon, authenticated;
revoke all on public.access_codes from anon, authenticated;

-- GENERATE CODE
create or replace function public.claim_code(p_token uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
 v_code text;
begin
 if p_token is null then
  raise exception 'INVALID TOKEN';
 end if;

 perform pg_advisory_xact_lock(170017);

 select code into v_code
 from public.access_codes
 where claim_token=p_token;

 if v_code is not null then
  return v_code;
 end if;

 if (select count(*) from public.access_codes)>=17 then
  raise exception 'ALL 17 CODES HAVE BEEN CLAIMED';
 end if;

 loop
  v_code:=upper(encode(gen_random_bytes(5),'hex'));
  exit when not exists(
   select 1 from public.access_codes where code=v_code
  );
 end loop;

 insert into public.access_codes(code,claim_token)
 values(v_code,p_token);

 return v_code;
end;
$$;

-- VALIDATE CODE
create or replace function public.validate_code(p_code text)
returns boolean
language sql
security definer
set search_path = ''
as $$
 select exists(
  select 1 from public.access_codes
  where code=upper(trim(p_code))
 );
$$;

-- SPIN ONCE
create or replace function public.spin_code(p_code text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
 v_id uuid;
 v_participant uuid;
 v_number integer;
begin
 select id,participant_id
 into v_id,v_participant
 from public.access_codes
 where code=upper(trim(p_code))
 for update;

 if v_id is null then
  raise exception 'INVALID CODE';
 end if;

 if v_participant is not null then
  raise exception 'ALREADY SPUN';
 end if;

 if (select count(*) from public.participants)<>17 then
  raise exception 'ADMIN MUST ADD 17 PARTICIPANTS';
 end if;

 select id,number
 into v_participant,v_number
 from public.participants
 where id not in(
  select participant_id
  from public.access_codes
  where participant_id is not null
 )
 order by random()
 limit 1
 for update skip locked;

 if v_participant is null then
  raise exception 'NO PARTICIPANTS LEFT';
 end if;

 update public.access_codes
 set participant_id=v_participant,
     spun_at=now()
 where id=v_id;

 return v_number;
end;
$$;

-- GET PREVIOUS NUMBER
create or replace function public.get_spin_number(p_code text)
returns integer
language sql
security definer
set search_path = ''
as $$
 select p.number
 from public.access_codes c
 join public.participants p on p.id=c.participant_id
 where c.code=upper(trim(p_code))
 and c.spun_at is not null;
$$;

-- REVEAL NAME
create or replace function public.reveal_code(p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
 v_name text;
begin
 select p.name into v_name
 from public.access_codes c
 join public.participants p on p.id=c.participant_id
 where c.code=upper(trim(p_code))
 and c.spun_at is not null;

 if v_name is null then
  raise exception 'RESULT NOT FOUND';
 end if;

 return v_name;
end;
$$;

revoke all on function public.claim_code(uuid) from public;
revoke all on function public.validate_code(text) from public;
revoke all on function public.spin_code(text) from public;
revoke all on function public.get_spin_number(text) from public;
revoke all on function public.reveal_code(text) from public;

grant execute on function public.claim_code(uuid) to anon,authenticated;
grant execute on function public.validate_code(text) to anon,authenticated;
grant execute on function public.spin_code(text) to anon,authenticated;
grant execute on function public.get_spin_number(text) to anon,authenticated;
grant execute on function public.reveal_code(text) to anon,authenticated;
