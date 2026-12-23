alter table public.catches drop constraint if exists catches_status_check;
alter table public.catches add constraint catches_status_check
 check(status in ('pending_review','verified','collected','rejected','expired'));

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
 if d->>'synthetic'='true' then
  null; -- hold for review even if the other signals agree
 elsif d->>'eligible'='true' and c.confidence>=0.95 and jsonb_array_length(candidates)=1 and m->>'type'=c.aircraft_icao
 and abs((m->>'delta')::numeric)<=45 and (m->>'km')::numeric<=12 and abs(extract(epoch from ts-now()))<=90 then
  perform airdex.decide(c.id,'verified',null,jsonb_build_object('candidate',m->>'id','reason','Automatic · photo and ADS-B agree'));
  select * into c from catches where id=c.id;
 elsif d->>'collect'='true' and c.confidence>=0.5 then
  update catches set status='collected' where id=c.id returning * into c;
 end if;
 return jsonb_build_object('id',c.id,'status',c.status,'points',c.points_awarded);
end $$;
