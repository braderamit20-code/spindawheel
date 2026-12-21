-- SECRET SANTA NAME-ONLY DRAW SETUP. Back up database before running.
create extension if not exists pgcrypto;
create table if not exists public.participants (
 id uuid primary key default gen_random_uuid(), number integer unique not null check(number between 1 and 17), name text not null, created_at timestamptz default now()
);
create unique index if not exists participants_name_ci_unique on public.participants(lower(trim(name)));
create table if not exists public.secret_santa_draws (
 id uuid primary key default gen_random_uuid(),
 drawer_id uuid not null unique references public.participants(id) on delete cascade,
 recipient_id uuid not null unique references public.participants(id) on delete restrict,
 draw_token uuid not null unique, spun_at timestamptz not null default now(), revealed_at timestamptz,
 constraint no_self_draw check(drawer_id <> recipient_id)
);
alter table public.participants enable row level security;
alter table public.secret_santa_draws enable row level security;
revoke all on public.participants from anon, authenticated;
revoke all on public.secret_santa_draws from anon, authenticated;
create or replace function public.get_available_numbers() returns table(number integer)
language sql security definer set search_path = '' as $$
 select p.number from public.participants p where not exists(select 1 from public.secret_santa_draws d where d.recipient_id=p.id) order by p.number;
$$;
create or replace function public.spin_by_name(p_name text,p_token uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_drawer uuid; v_recipient uuid; v_number integer; v_existing public.secret_santa_draws%rowtype; v_remaining integer;
begin
 if p_token is null or nullif(trim(p_name),'') is null then raise exception 'Please enter your name.'; end if;
 perform pg_advisory_xact_lock(hashtext('secret_santa_draw_lock'));
 select * into v_existing from public.secret_santa_draws where draw_token=p_token;
 if found then select number into v_number from public.participants where id=v_existing.recipient_id; return v_number; end if;
 select id into v_drawer from public.participants where lower(trim(name))=lower(trim(p_name));
 if v_drawer is null then raise exception 'Name not found. Please use the exact name added by the admin.'; end if;
 if exists(select 1 from public.secret_santa_draws where drawer_id=v_drawer) then raise exception 'This participant has already completed a spin. Use the same browser used for the original draw.'; end if;
 if (select count(*) from public.participants)<2 then raise exception 'At least two participants are required.'; end if;
 select count(*) into v_remaining from public.participants p where not exists(select 1 from public.secret_santa_draws d where d.recipient_id=p.id);
 if v_remaining=0 then raise exception 'No recipients remain.'; end if;
 -- Do not allow a choice that would leave only the drawer as the final unassigned recipient.
 select p.id,p.number into v_recipient,v_number from public.participants p
 where p.id<>v_drawer and not exists(select 1 from public.secret_santa_draws d where d.recipient_id=p.id)
 and not (v_remaining=1) order by random() limit 1;
 if v_recipient is null then raise exception 'No valid recipient is available. Contact the administrator.'; end if;
 insert into public.secret_santa_draws(drawer_id,recipient_id,draw_token) values(v_drawer,v_recipient,p_token);
 return v_number;
end; $$;
create or replace function public.get_my_draw(p_token uuid) returns table(drawer_name text,draw_number integer,revealed_name text)
language sql security definer set search_path = '' as $$
 select drawer.name,recipient.number,case when d.revealed_at is not null then recipient.name else null end
 from public.secret_santa_draws d join public.participants drawer on drawer.id=d.drawer_id join public.participants recipient on recipient.id=d.recipient_id where d.draw_token=p_token;
$$;
create or replace function public.reveal_my_draw(p_token uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
 update public.secret_santa_draws d set revealed_at=coalesce(d.revealed_at,now()) where d.draw_token=p_token
 returning (select p.name from public.participants p where p.id=d.recipient_id) into v_name;
 if v_name is null then raise exception 'No saved draw found for this browser.'; end if; return v_name;
end; $$;
create or replace function public.admin_draw_status() returns json
language plpgsql security definer set search_path = '' as $$
declare v_total integer; v_drawn integer;
begin
 if not public.is_admin() then raise exception 'Admin access only.'; end if;
 select count(*) into v_total from public.participants; select count(*) into v_drawn from public.secret_santa_draws;
 return json_build_object('total_participants',v_total,'draws_completed',v_drawn);
end; $$;
revoke all on function public.get_available_numbers() from public;
revoke all on function public.spin_by_name(text,uuid) from public;
revoke all on function public.get_my_draw(uuid) from public;
revoke all on function public.reveal_my_draw(uuid) from public;
revoke all on function public.admin_draw_status() from public;
grant execute on function public.get_available_numbers() to anon,authenticated;
grant execute on function public.spin_by_name(text,uuid) to anon,authenticated;
grant execute on function public.get_my_draw(uuid) to anon,authenticated;
grant execute on function public.reveal_my_draw(uuid) to anon,authenticated;
grant execute on function public.admin_draw_status() to authenticated;
-- Existing participants, Supabase Auth admin users, and is_admin() helper are retained.
