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
