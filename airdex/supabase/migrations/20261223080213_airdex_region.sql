insert into public.airports(icao,iata,name,tz_iana,lat,lon) values
('EFOU','OUL','Oulu','Europe/Helsinki',64.9301,25.3546),
('EFRO','RVN','Rovaniemi','Europe/Helsinki',66.5648,25.8304),
('EFTP','TMP','Tampere–Pirkkala','Europe/Helsinki',61.4141,23.6044),
('EFTU','TKU','Turku','Europe/Helsinki',60.5141,22.2628),
('EFVA','VAA','Vaasa','Europe/Helsinki',63.0507,21.7622),
('EFKU','KUO','Kuopio','Europe/Helsinki',63.0072,27.7978),
('EFKI','KAJ','Kajaani','Europe/Helsinki',64.2855,27.6924),
('EFKT','KTT','Kittilä','Europe/Helsinki',67.701,24.8468),
('EFIV','IVL','Ivalo','Europe/Helsinki',68.6073,27.4053),
('EFKS','KAO','Kuusamo','Europe/Helsinki',65.9876,29.2394),
('EFJO','JOE','Joensuu','Europe/Helsinki',62.6629,29.6075),
('EFJY','JYV','Jyväskylä','Europe/Helsinki',62.3995,25.6783),
('EFKE','KEM','Kemi–Tornio','Europe/Helsinki',65.7787,24.5821),
('EFKK','KOK','Kokkola–Pietarsaari','Europe/Helsinki',63.7212,23.1431),
('EFMA','MHQ','Mariehamn','Europe/Helsinki',60.1222,19.8982),
('EFPO','POR','Pori','Europe/Helsinki',61.4617,21.8),
('EFSA','SVL','Savonlinna','Europe/Helsinki',61.9431,28.9451),
('EFLP','LPP','Lappeenranta','Europe/Helsinki',61.0445,28.1444),
('EFET','ENF','Enontekiö','Europe/Helsinki',68.3626,23.4243),
('ESSA','ARN','Stockholm Arlanda','Europe/Stockholm',59.6519,17.9186),
('ENGM','OSL','Oslo Gardermoen','Europe/Oslo',60.1939,11.1004),
('EKCH','CPH','Copenhagen','Europe/Copenhagen',55.6181,12.656),
('EETN','TLL','Tallinn','Europe/Tallinn',59.4133,24.8328)
on conflict (icao) do nothing;

alter table public.users add column if not exists home_airport text references public.airports(icao);
create index if not exists users_home_airport on public.users(home_airport);
grant update(home_airport) on public.users to authenticated;
drop policy if exists ad_home on public.users;
create policy ad_home on public.users for update to authenticated
 using (id=(select auth.uid())) with check(id=(select auth.uid()));

-- Older clients also see only global quests and their chosen airport.
drop policy if exists ad_catalog on public.weekly_challenges;
create policy ad_catalog on public.weekly_challenges for select to authenticated
 using (airport_icao is null or airport_icao=(select home_airport from public.users where id=(select auth.uid())));
