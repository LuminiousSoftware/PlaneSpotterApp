create table if not exists airdex.predictions(
 fingerprint text primary key check(fingerprint ~ '^[0-9a-f]{64}$'),
 aircraft_icao text not null references public.aircraft_types,
 confidence numeric not null check(confidence between 0 and 1),
 ambiguous boolean not null default true,
 model_version text not null, created_at timestamptz not null default now());
create table if not exists airdex.upload_limits(user_id uuid primary key references public.users,started timestamptz not null, requests int not null);
create or replace function airdex.inspect_upload(u uuid, digest text) returns jsonb language plpgsql security definer set search_path='' as $$
declare n int; result jsonb;
begin
 insert into airdex.upload_limits as l values(u,now(),1)
 on conflict(user_id) do update set
 started=case when l.started<now()-interval '1 minute' then now() else l.started end,
 requests=case when l.started<now()-interval '1 minute' then 1 else l.requests+1 end returning requests into n;
 if n>10 then raise exception 'Upload limit reached'; end if;
 select jsonb_build_object('type',p.aircraft_icao,'confidence',p.confidence,'ambiguous',p.ambiguous) into result
 from airdex.predictions p where fingerprint=digest;
 return result;
end $$;
create or replace function public.airdex_inspect(u uuid,digest text) returns jsonb language sql security invoker set search_path='' as $$select airdex.inspect_upload(u,digest)$$;
revoke all on function airdex.inspect_upload(uuid,text), public.airdex_inspect(uuid,text) from public,authenticated,anon;
grant execute on function airdex.inspect_upload(uuid,text), public.airdex_inspect(uuid,text) to service_role;
