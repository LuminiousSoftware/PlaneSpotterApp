create or replace function airdex.social(op text,d jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  me uuid := auth.uid();
  other uuid;
  h text := lower(regexp_replace(trim(d->>'handle'),'^@',''));
  existing public.friendships;
begin
  if me is null or not exists(select from public.users where id=me) then
    raise exception 'Sign in and choose a handle first.';
  end if;
  if op='home' then
    return jsonb_build_object(
      'badges',coalesce((select jsonb_agg(p.title order by r.granted_at,p.id)
        from public.user_rewards r join public.reward_packs p on p.id=r.pack_id where r.user_id=me),'[]'::jsonb),
      'contacts',coalesce((select jsonb_agg(jsonb_build_object('handle',u.handle,'status',
        case when f.accepted then 'friends' when f.user_id=me then 'sent' else 'incoming' end) order by u.handle)
        from public.friendships f join public.users u on u.id=case when f.user_id=me then f.friend_id else f.user_id end
        where f.user_id=me or f.friend_id=me),'[]'::jsonb));
  end if;
  if h is null or h !~ '^[a-z0-9_]{3,24}$' then raise exception 'Use 3–24 letters, numbers or underscores.'; end if;
  select id into other from public.users where handle=h;
  if other is null then raise exception 'No spotter found with that handle.'; end if;
  if me=other then raise exception 'That is your own handle.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(me,other)::text||greatest(me,other)::text,2));
  select * into existing from public.friendships where
    (user_id=me and friend_id=other) or (user_id=other and friend_id=me) for update;
  if op='friend_send' then
    if existing.accepted then raise exception 'You are already friends.'; end if;
    if existing.user_id=other then raise exception 'You already have an incoming request. Tap Accept.'; end if;
    if existing.user_id is null then insert into public.friendships values(me,other,false); end if;
  elsif op='friend_accept' and existing.user_id=other and not existing.accepted then
    update public.friendships set accepted=true where user_id=other and friend_id=me;
  elsif (op='friend_cancel' and existing.user_id=me and not existing.accepted)
     or (op='friend_decline' and existing.user_id=other and not existing.accepted)
     or (op='friend_remove' and existing.accepted) then
    delete from public.friendships where user_id=existing.user_id and friend_id=existing.friend_id;
  else raise exception 'This request has changed. Refresh your friends list.';
  end if;
  return '{}'::jsonb;
end $$;
revoke all on function airdex.social(text,jsonb) from public,anon;
grant execute on function airdex.social(text,jsonb) to authenticated;

create or replace function public.airdex_action(op text,d jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$
  select case when op='home' then airdex.action(op,d) || airdex.social(op,d)
    when op in ('friend_send','friend_accept','friend_decline','friend_cancel','friend_remove') then airdex.social(op,d)
    else airdex.action(op,d) end
$$;
