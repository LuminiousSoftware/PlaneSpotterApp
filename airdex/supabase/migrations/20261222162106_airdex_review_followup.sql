create index if not exists c_airport_fk on public.catches(airport_icao);
create index if not exists w_airport_fk on public.weekly_challenges(airport_icao);
create index if not exists w_type_fk on public.weekly_challenges(aircraft_icao);
create index if not exists prediction_type_fk on airdex.predictions(aircraft_icao);
alter table public.catches add column if not exists reply text;
alter table public.catches add column if not exists replied_at timestamptz;
create or replace function airdex.reply(cid uuid, note text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or note is null or length(trim(note)) not between 1 and 500 then raise exception 'Enter 1–500 characters'; end if;
 update public.catches c set reply=trim(note),replied_at=now() where c.id=cid and c.user_id=auth.uid()
 and c.status='pending_review' and exists(select from public.catch_reviews r where r.catch_id=c.id
 and r.decision='info' and (c.replied_at is null or c.replied_at<r.created_at));
 if not found then raise exception 'No outstanding question'; end if;
end $$;
create or replace function public.airdex_reply(cid uuid,note text) returns void language sql security invoker set search_path='' as $$select airdex.reply(cid,note)$$;
create or replace function airdex.expire(days int default 30) returns int language plpgsql set search_path='' as $$
declare n int;
begin
 if days is null or days<1 then raise exception 'Minimum age is one day'; end if;
 with stale as (update public.catches set status='expired' where status='pending_review'
 and greatest(created_at,replied_at)<now()-make_interval(days=>days) returning id)
 insert into public.catch_reviews(catch_id,decision,reason) select id,'expired','Review window elapsed' from stale;
 get diagnostics n = row_count;
 return n;
end $$;
revoke all on function airdex.expire(int),airdex.reply(uuid,text),public.airdex_reply(uuid,text) from public,anon,authenticated,service_role;
grant execute on function airdex.reply(uuid,text),public.airdex_reply(uuid,text) to authenticated;
drop policy if exists ad_photos on storage.objects;
create policy ad_photos on storage.objects for select to authenticated using(bucket_id='spotting-photos' and exists(
 select from public.catches c where storage.objects.name=c.thumb_url or
 (storage.objects.name=c.photo_url and c.user_id=(select auth.uid()))));
