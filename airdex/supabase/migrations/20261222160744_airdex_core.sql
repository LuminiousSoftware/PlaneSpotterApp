create schema if not exists airdex;
revoke all on schema airdex from public,anon;
grant usage on schema airdex to authenticated, service_role;
create table if not exists public.users(
 id uuid primary key references auth.users, handle text unique not null check(handle ~ '^[a-z0-9_]{3,24}$'),
 xp int not null default 0 check(xp>=0),
 rank_tier text generated always as (case when xp>=2500 then 'Captain' when xp>=1000 then 'Pilot' when xp>=300 then 'Observer' else 'Cadet' end) stored,
 created_at timestamptz not null default now());
create table if not exists airdex.reviewers(id uuid primary key references public.users);
create table if not exists public.airports(
 icao text primary key,iata text unique not null,name text not null,tz_iana text not null,
 lat double precision not null check(abs(lat)<=90),lon double precision not null check(abs(lon)<=180));
create table if not exists public.aircraft_types(
 icao text primary key,family text not null,wake_category text not null,
 rarity_tier text not null check(rarity_tier in ('Common','Rare','Epic','Legendary')));
create table if not exists public.catches(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.users,
 airport_icao text not null references public.airports, aircraft_icao text not null references public.aircraft_types,
 registration text,icao_hex text check(icao_hex ~ '^[0-9a-f]{6}$'), airline_icao text check(airline_icao ~ '^[A-Z]{3}$'),
 photo_url text not null,thumb_url text not null,captured_at_utc timestamptz not null,created_at timestamptz not null default now(),
 confidence numeric not null check(confidence between 0 and 1),
 status text not null default 'pending_review' check(status in ('pending_review','verified','rejected','expired')),
 telemetry_candidates jsonb not null default '[]' check(jsonb_typeof(telemetry_candidates)='array' and jsonb_array_length(telemetry_candidates)<=3),
 telemetry_candidate_id text,points_awarded int not null default 0 check(points_awarded>=0),
 verified_by uuid references public.users, verified_at timestamptz,rejection_reason text,review_note text,
 evidence_note text not null, fingerprint text not null, visual_hash bit(64) not null,
 check((status='verified')=(points_awarded>0)), check((status='verified')=(verified_at is not null)),
 check(status<>'rejected' or nullif(trim(rejection_reason),'') is not null),unique(user_id,fingerprint));
create index if not exists catches_queue on public.catches(status,airport_icao,created_at);
create index if not exists catches_week on public.catches(user_id,captured_at_utc);
create index if not exists catches_type on public.catches(aircraft_icao);
create index if not exists catches_verifier on public.catches(verified_by);
create table if not exists public.catch_reviews(
 id uuid primary key default gen_random_uuid(), catch_id uuid not null references public.catches,
 reviewer_id uuid references public.users, decision text not null check(decision in ('verified','rejected','info','expired','reversed')),
 reason text, created_at timestamptz not null default now());
create index if not exists reviews_rate on public.catch_reviews(reviewer_id,created_at);
create index if not exists reviews_history on public.catch_reviews(catch_id);
create table if not exists public.communities(
 id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name)) between 2 and 48),
 invite_code text unique not null default replace(gen_random_uuid()::text,'-',''));
create table if not exists public.community_members(
 community_id uuid references public.communities,user_id uuid references public.users,
 role text not null check(role in ('owner','member')),primary key(community_id,user_id));
create index if not exists members_user on public.community_members(user_id);
create table if not exists public.friendships(
 user_id uuid references public.users,friend_id uuid references public.users,
 accepted boolean not null default false,primary key(user_id,friend_id),check(user_id<>friend_id));
create unique index if not exists friendship_pair on public.friendships(least(user_id,friend_id),greatest(user_id,friend_id));
create index if not exists friends_reverse on public.friendships(friend_id);
create table if not exists public.weekly_challenges(
 id uuid primary key default gen_random_uuid(),title text not null, starts_at timestamptz not null, ends_at timestamptz not null,
 target int not null check(target>0),aircraft_icao text references public.aircraft_types,airport_icao text references public.airports,
 widebody boolean not null default false,check(ends_at>starts_at),unique(starts_at,title));
create table if not exists public.challenge_progress(
 user_id uuid references public.users,challenge_id uuid references public.weekly_challenges,
 progress int not null check(progress>=0),completed_at timestamptz,primary key(user_id,challenge_id));
create index if not exists progress_week on public.challenge_progress(challenge_id);
create table if not exists public.card_exports(
 id uuid primary key default gen_random_uuid(),catch_id uuid not null references public.catches,
 format text not null check(format in ('png','pdf_3x3')),paper_size text check(paper_size in ('A4','LETTER')),
 asset_url text not null, created_at timestamptz not null default now(), unique(catch_id,asset_url));
insert into public.airports values
('LEMG','AGP','Málaga–Costa del Sol','Europe/Madrid',36.6749,-4.4991),
('LEMD','MAD','Madrid–Barajas','Europe/Madrid',40.4722,-3.5608),
('LEBL','BCN','Barcelona El Prat','Europe/Madrid',41.297,2.078),
('EFHK','HEL','Helsinki–Vantaa','Europe/Helsinki',60.3172,24.9633),
('EGLL','LHR','London Heathrow','Europe/London',51.4706,-0.46194),
('EDDF','FRA','Frankfurt','Europe/Berlin',50.0379,8.5622),
('EHAM','AMS','Amsterdam Schiphol','Europe/Amsterdam',52.3086,4.7639),
('LFPG','CDG','Paris Charles de Gaulle','Europe/Paris',49.0097,2.5479),
('KJFK','JFK','New York JFK','America/New_York',40.6398,-73.7789),
('KLAX','LAX','Los Angeles','America/Los_Angeles',33.9416,-118.4085),
('OMDB','DXB','Dubai','Asia/Dubai',25.2532,55.3657),
('RJTT','HND','Tokyo Haneda','Asia/Tokyo',35.5494,139.7798)
on conflict do nothing;
insert into public.aircraft_types values
('A319','Airbus A319','M','Common'),('A320','Airbus A320','M','Common'),('A20N','Airbus A320neo','M','Common'),
('A321','Airbus A321','M','Common'),('A21N','Airbus A321neo','M','Rare'),('A333','Airbus A330-300','H','Rare'),
('A359','Airbus A350-900','H','Epic'),('A35K','Airbus A350-1000','H','Epic'),('A388','Airbus A380','J','Legendary'),
('B738','Boeing 737-800','M','Common'),('B38M','Boeing 737 MAX 8','M','Common'),
('B744','Boeing 747-400','H','Legendary'),('B748','Boeing 747-8','H','Legendary'),
('B77W','Boeing 777-300ER','H','Epic'),('B789','Boeing 787-9','H','Rare'),
('B788','Boeing 787-8','H','Rare'),('E190','Embraer 190','M','Rare'),('AT76','ATR 72-600','M','Rare'),
('C172','Cessna 172','L','Common'),('MD11','McDonnell Douglas MD-11','H','Legendary')
on conflict do nothing;

do $$ declare t text; begin
 foreach t in array array['users','airports','aircraft_types','catches','catch_reviews','communities','community_members','friendships','weekly_challenges','challenge_progress','card_exports'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon, authenticated, public',t);
  execute format('grant select on public.%I to authenticated',t);
 end loop;
 foreach t in array array['airports','aircraft_types','weekly_challenges'] loop
  execute format('drop policy if exists ad_catalog on public.%I',t);
  execute format('create policy ad_catalog on public.%I for select to authenticated using(true)',t);
 end loop;
end $$;
grant select on public.airports,public.aircraft_types to service_role;
create or replace function airdex.reviewer() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from airdex.reviewers where id=auth.uid())
$$;
revoke all on function airdex.reviewer() from public,anon;
grant execute on function airdex.reviewer() to authenticated;
drop policy if exists ad_profile on public.users;
create policy ad_profile on public.users for select to authenticated using(id=(select auth.uid()));
drop policy if exists ad_catches on public.catches;
create policy ad_catches on public.catches for select to authenticated using(user_id=(select auth.uid()) or (select airdex.reviewer()) and status='pending_review');
drop policy if exists ad_reviews on public.catch_reviews;
create policy ad_reviews on public.catch_reviews for select to authenticated using(reviewer_id=(select auth.uid()) or exists(select from public.catches c where c.id=catch_id and c.user_id=(select auth.uid())));
drop policy if exists ad_progress on public.challenge_progress;
create policy ad_progress on public.challenge_progress for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists ad_members on public.community_members;
create policy ad_members on public.community_members for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists ad_groups on public.communities;
create policy ad_groups on public.communities for select to authenticated using(id in(select community_id from public.community_members where user_id=(select auth.uid())));
drop policy if exists ad_friends on public.friendships;
create policy ad_friends on public.friendships for select to authenticated using((select auth.uid()) in (user_id,friend_id));
drop policy if exists ad_cards on public.card_exports;
create policy ad_cards on public.card_exports for select to authenticated using(exists(select from public.catches c where c.id=catch_id and c.user_id=(select auth.uid()) and c.status='verified'));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('spotting-photos','spotting-photos',false,8388608,array['image/jpeg','image/png']),
('card-exports','card-exports',false,16777216,array['image/png','application/pdf'])
on conflict(id) do nothing;
drop policy if exists ad_photos on storage.objects;
create policy ad_photos on storage.objects for select to authenticated using(bucket_id='spotting-photos' and exists(
 select from public.catches c where storage.objects.name in (c.photo_url,c.thumb_url)));
drop policy if exists ad_export_insert on storage.objects;
create policy ad_export_insert on storage.objects for insert to authenticated with check(bucket_id='card-exports'
 and split_part(name,'/',1)=(select auth.uid())::text and exists(select from public.catches c where c.id::text=split_part(storage.objects.name,'/',2) and c.user_id=(select auth.uid()) and status='verified'));
drop policy if exists ad_export_read on storage.objects;
create policy ad_export_read on storage.objects for select to authenticated using(bucket_id='card-exports'
 and split_part(name,'/',1)=(select auth.uid())::text and exists(select from public.catches c where c.id::text=split_part(storage.objects.name,'/',2) and c.user_id=(select auth.uid()) and status='verified'));
