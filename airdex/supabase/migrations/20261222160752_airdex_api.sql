create or replace function airdex.week(w timestamptz) returns void language plpgsql set search_path=public,pg_temp as $$
declare s timestamptz:=date_trunc('week',w,'UTC'); typ text:=case when extract(week from s at time zone 'UTC')::int%2=0 then 'B738' else 'A320' end;
begin
 insert into weekly_challenges(title,starts_at,ends_at,target,aircraft_icao,airport_icao,widebody) values
 ('Collect 3 × '||typ,s,s+interval '168 hours',3,typ,null,false),
 ('Widebody at Málaga',s,s+interval '168 hours',1,null,'LEMG',true),
 ('Five verified catches',s,s+interval '168 hours',5,null,null,false)
 on conflict do nothing;
end $$;

create or replace function airdex.score(u uuid, captured timestamptz) returns void language plpgsql set search_path=public,pg_temp as $$
begin
 perform airdex.week(captured);
 update users set xp=(select coalesce(sum(points_awarded),0) from catches where user_id=u and status='verified') where id=u;
 insert into challenge_progress(user_id,challenge_id,progress,completed_at)
 select u,w.id,count(c.id),case when count(c.id)>=w.target then now() end
 from weekly_challenges w left join catches c on c.user_id=u and c.status='verified'
 and c.captured_at_utc>=w.starts_at and c.captured_at_utc<w.ends_at
 and (w.aircraft_icao is null or w.aircraft_icao=c.aircraft_icao)
 and (w.airport_icao is null or w.airport_icao=c.airport_icao)
 and (not w.widebody or exists(select from aircraft_types t where t.icao=c.aircraft_icao and t.wake_category in ('H','J')))
 where captured>=w.starts_at and captured<w.ends_at group by w.id
 on conflict(user_id,challenge_id) do update set progress=excluded.progress,
 completed_at=case when excluded.completed_at is not null then coalesce(challenge_progress.completed_at,excluded.completed_at) end;
end $$;

create or replace function airdex.decide(cid uuid, action text, actor uuid, data jsonb)
returns void language plpgsql set search_path=public,pg_temp as $$
declare c catches; choice jsonb; typ text; hx text; pts int; note text:=nullif(trim(data->>'reason'),'');
begin
 if actor is not null then
  perform pg_advisory_xact_lock(hashtextextended(actor::text,1));
  if (select count(*) from catch_reviews where reviewer_id=actor and created_at>now()-interval '1 minute')>=20 then raise exception 'Review limit reached'; end if;
 end if;
 select * into strict c from catches where id=cid for update;
 if c.status<>'pending_review' then raise exception 'Catch already decided'; end if;
 if actor=c.user_id then raise exception 'Self-review blocked'; end if;
 if action='verified' then
  if data->>'candidate' is not null then
   select value into strict choice from jsonb_array_elements(c.telemetry_candidates) where value->>'id'=data->>'candidate';
  end if;
  typ:=coalesce(nullif(data->>'type',''),choice->>'type',c.aircraft_icao);
  hx:=lower(coalesce(nullif(data->>'hex',''),choice->>'hex',c.icao_hex));
  if hx is null then raise exception 'Confirm a six-digit aircraft hex'; end if;
  select case rarity_tier when 'Legendary' then 250 when 'Epic' then 150 when 'Rare' then 90 else 50 end into strict pts from aircraft_types where icao=typ;
  perform 1 from users where id=c.user_id for update;
  update catches set status='verified',aircraft_icao=typ,icao_hex=hx,telemetry_candidate_id=choice->>'id',
  registration=coalesce(choice->>'registration',c.registration),airline_icao=coalesce(choice->>'airline',c.airline_icao),
  verified_by=actor,verified_at=now(),points_awarded=pts,review_note=null where id=cid;
  perform airdex.score(c.user_id,c.captured_at_utc);
 elsif action in ('rejected','info') and note is not null then
  update catches set status=case when action='info' then status else action end,
    rejection_reason=case when action='rejected' then note end,review_note=note where id=cid;
 else raise exception 'Decision or reason missing'; end if;
 insert into catch_reviews(catch_id,reviewer_id,decision,reason) values(cid,actor,action,left(note,500));
end $$;

-- Admin-only recovery. Reopen for independent review and remove any previous award.
create or replace function airdex.reverse_decision(cid uuid, admin_id uuid, why text) returns void
language plpgsql set search_path=public,pg_temp as $$
declare c catches;
begin
 select * into strict c from catches where id=cid for update;
 if c.status not in ('verified','rejected') or nullif(trim(why),'') is null or admin_id=c.user_id or
    not exists(select from airdex.reviewers where id=admin_id) then raise exception 'Invalid reversal'; end if;
 perform 1 from users where id=c.user_id for update;
 update catches set status='pending_review',points_awarded=0,verified_by=null,verified_at=null,rejection_reason=null,review_note=why where id=cid;
 perform airdex.score(c.user_id,c.captured_at_utc);
 insert into catch_reviews(catch_id,reviewer_id,decision,reason) values(cid,admin_id,'reversed',why);
end $$;

create or replace function airdex.ingest(u uuid,d jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare c catches; ts timestamptz:=(d->>'captured')::timestamptz; candidates jsonb:=d->'candidates'; m jsonb;
begin
 perform 1 from users where id=u for update;
 if not found then raise exception 'Profile required'; end if;
 select * into c from catches where user_id=u and (fingerprint=d->>'fingerprint' or
  (abs(extract(epoch from captured_at_utc-ts))<=90 and bit_count(visual_hash # (d->>'visual')::bit(64))<=5))
 order by created_at limit 1;
 if found then return jsonb_build_object('id',c.id,'duplicate',true,'status',c.status,'points',c.points_awarded); end if;
 if (select count(*) from catches where user_id=u and created_at>now()-interval '1 minute')>=6 then raise exception 'Upload limit reached'; end if;
 insert into catches(id,user_id,airport_icao,aircraft_icao,registration,airline_icao,icao_hex,photo_url,thumb_url,
 captured_at_utc,confidence,telemetry_candidates,evidence_note,fingerprint,visual_hash)
 values((d->>'id')::uuid,u,d->>'airport',d->>'type',d->>'registration',d->>'airline',d->>'hex',
 d->>'photo',d->>'thumb',ts,(d->>'confidence')::numeric,candidates,d->>'note',d->>'fingerprint',(d->>'visual')::bit(64)) returning * into c;
 m:=candidates->0;
 if d->>'eligible'='true' and c.confidence>=0.95 and jsonb_array_length(candidates)=1 and m->>'type'=c.aircraft_icao
 and abs((m->>'delta')::numeric)<=45 and (m->>'km')::numeric<=12 and abs(extract(epoch from ts-now()))<=90 then
  perform airdex.decide(c.id,'verified',null,jsonb_build_object('candidate',m->>'id','reason','Automatic · photo and ADS-B agree'));
  select * into c from catches where id=c.id;
 end if;
 return jsonb_build_object('id',c.id,'status',c.status,'points',c.points_awarded);
end $$;

create or replace function airdex.action(op text,d jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid(); g uuid; f uuid; cid uuid; asset text; h text:=lower(trim(d->>'handle'));
begin
 if u is null then raise exception 'Sign in required'; end if;
 if op='profile' then
  insert into users(id,handle) values(u,h) on conflict(id) do update set handle=excluded.handle;
 end if;
 if not exists(select from users where id=u) then raise exception 'Choose a handle first'; end if;
 if op='review' then
  if not airdex.reviewer() then raise exception 'Reviewer only'; end if;
  perform airdex.decide((d->>'id')::uuid,d->>'decision',u,d);
 elsif op='create' then
  insert into communities(name) values(trim(d->>'name')) returning id into g;
  insert into community_members values(g,u,'owner');
 elsif op='join' then
  select id into strict g from communities where invite_code=trim(d->>'code');
  insert into community_members values(g,u,'member') on conflict do nothing;
 elsif op='friend' then
  select id into strict f from users where handle=h and id<>u;
  update friendships set accepted=true where user_id=f and friend_id=u;
  if not found then insert into friendships values(u,f,false) on conflict do nothing; end if;
 elsif op='export' then
  asset:=d->>'path';
  if split_part(asset,'/',1)<>u::text or not exists(select from storage.objects where bucket_id='card-exports' and name=asset)
    then raise exception 'Missing export'; end if;
  for cid in select value::uuid from jsonb_array_elements_text(d->'ids') loop
   if not exists(select from catches where id=cid and user_id=u and status='verified') then raise exception 'Verified catches only'; end if;
   insert into card_exports(catch_id,format,paper_size,asset_url) values(cid,d->>'format',d->>'paper',asset) on conflict do nothing;
  end loop;
 elsif op='home' then
  perform airdex.week(now());
  return jsonb_build_object('reviewer',airdex.reviewer(),'requests',coalesce((select jsonb_agg(handle) from users where id in
    (select user_id from friendships where friend_id=u and not accepted)),'[]'::jsonb));
 elsif op='board' then
  g:=nullif(d->>'group','')::uuid;
  if g is not null and not exists(select from community_members where user_id=u and community_id=g) then raise exception 'Members only'; end if;
  return coalesce((select jsonb_agg(b order by b.xp desc,b.n desc,b.first_at,b.handle) from
   (select p.handle,p.rank_tier,p.xp,count(*) n,min(c.verified_at) first_at from users p join catches c on p.id=c.user_id and c.status='verified'
   where (g is null and (p.id=u or exists(select from friendships where accepted and (user_id=u and friend_id=p.id or friend_id=u and user_id=p.id))))
   or (g is not null and p.id in(select user_id from community_members where community_id=g)) group by p.id) b),'[]'::jsonb);
 elsif op<>'profile' then raise exception 'Unknown action'; end if;
 return '{}'::jsonb;
end $$;

create or replace function public.airdex_action(op text,d jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select airdex.action(op,d)$$;
create or replace function public.airdex_ingest(u uuid,d jsonb) returns jsonb language sql security invoker set search_path='' as $$select airdex.ingest(u,d)$$;
revoke all on all functions in schema airdex from public,anon,authenticated,service_role;
revoke all on function public.airdex_action(text,jsonb),public.airdex_ingest(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function airdex.reviewer(),airdex.action(text,jsonb),public.airdex_action(text,jsonb) to authenticated;
grant execute on function airdex.ingest(uuid,jsonb),public.airdex_ingest(uuid,jsonb) to service_role;
select airdex.week(now());
