-- Only server administrators can publish or assign rewards.
create table if not exists public.reward_packs (
  id text primary key,
  title text not null check (length(title) between 1 and 64),
  description text not null default '' check (length(description) <= 500)
);
create table if not exists public.reward_cards (
  pack_id text references public.reward_packs on delete cascade,
  code text check (length(code) between 1 and 8),
  name text not null check (length(name) between 1 and 80),
  color text not null default '#ffba55' check (color ~ '^#[0-9a-fA-F]{6}$'),
  cue text not null check (length(cue) between 1 and 500),
  position integer not null default 0,
  primary key(pack_id, code)
);
create table if not exists public.user_rewards (
  user_id uuid references public.users on delete cascade,
  pack_id text references public.reward_packs on delete cascade,
  granted_at timestamptz not null default now(),
  primary key(user_id,pack_id)
);
create index if not exists user_rewards_pack on public.user_rewards(pack_id);
alter table public.reward_packs enable row level security;
alter table public.reward_cards enable row level security;
alter table public.user_rewards enable row level security;
revoke all on public.user_rewards, public.reward_packs, public.reward_cards from public, anon, authenticated;
grant select on public.user_rewards, public.reward_packs, public.reward_cards to authenticated;
grant select,insert,update,delete on public.user_rewards, public.reward_packs, public.reward_cards to service_role;
drop policy if exists own_rewards on public.user_rewards;
create policy own_rewards on public.user_rewards for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists own_packs on public.reward_packs;
create policy own_packs on public.reward_packs for select to authenticated using(
  id in (select pack_id from public.user_rewards where user_id=(select auth.uid()))
);
drop policy if exists own_cards on public.reward_cards;
create policy own_cards on public.reward_cards for select to authenticated using(
  pack_id in (select pack_id from public.user_rewards where user_id=(select auth.uid()))
);

insert into public.reward_packs values
('founding','Founding Spotter','These are spotting guides. Your verified total only counts your own catches.')
on conflict do nothing;
insert into public.reward_cards(pack_id,code,name,color,cue,position) values
('founding','A388','Airbus A380','#ffba55','Look for two rows of windows along the full fuselage and four engines under the wings.',1),
('founding','B744','Boeing 747-400','#76dfcb','Look for a short upper deck behind the cockpit, four engines and upright winglets on most variants.',2),
('founding','B789','Boeing 787-9','#9ebeff','Look for two engines with sawtooth edges at the rear and long, swept wingtips. Check the registration to confirm the variant.',3)
on conflict do nothing;
insert into public.user_rewards(user_id,pack_id)
select id,'founding' from public.users where founding_pack on conflict do nothing;
