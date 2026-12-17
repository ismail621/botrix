-- تحديث Botrix: المدير والكورسات والخدمات. شغّله بعد setup.sql (وتقدر تعيد تشغيله من غير مشكلة)
begin;
alter table public.admins add column if not exists role text not null default 'admin' check (role in ('admin','manager'));

create table if not exists public.items (
  id bigint generated always as identity primary key,
  type text not null check (type in ('course','service')),
  title text not null check (char_length(title) between 1 and 50),
  details text not null default '' check (char_length(details) <= 500),
  price text not null default '' check (char_length(price) <= 40),
  sort int not null default 0,
  active boolean not null default true
);
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  headline text not null default 'من أول لمبة لحد أول روبوت' check (char_length(headline) <= 80),
  intro text not null default 'بنعلّم الطلاب الهندسة بإيديهم من سن 9 سنين، وبننفذ المشاريع الهندسية من الفكرة لحد المجسم.' check (char_length(intro) <= 300),
  facebook text not null default '' check (facebook = '' or facebook like 'https://%'),
  whatsapp text not null default '' check (whatsapp ~ '^[0-9]{0,15}$')
);
insert into public.settings (id) values (1) on conflict do nothing;

insert into public.items (type, title, details, sort)
select * from (values
  ('course','Electronics','البطارية والمقاومة والـ LED والحساسات، وتوصيل دواير على الـ breadboard.',1),
  ('course','Arduino','تكتب كود يشغّل اللمبات والمواتير ويقرا الحساسات.',2),
  ('course','UGV','تبني عربية روبوت، تتحكم فيها، وتخليها تمشي لوحدها.',3),
  ('service','مشاريع هندسية','لطلاب هندسة وغيرهم، أي مشروع هندسي.',1),
  ('service','طباعة 3D','ابعت ملف المجسم أو الفكرة واحنا نطبعها.',2),
  ('service','تصميم','بنرسم التصميم على حسب المقاسات اللي محتاجها.',3),
  ('service','قص خشب وأكريليك','قطع على مقاسك لمشروعك أو لأي شغل تاني.',4)
) v(type,title,details,sort)
where not exists (select 1 from public.items);

create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.admins where user_id = auth.uid() and role = 'manager') $$;

create or replace function public.list_admins() returns table (email text, role text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_manager() then raise exception 'not allowed'; end if;
  return query select u.email::text, a.role from public.admins a join auth.users u on u.id = a.user_id order by a.role desc, u.email;
end $$;

-- p_role: admin أو manager أو none (للشيل)
create or replace function public.set_admin(p_email text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  if not public.is_manager() then raise exception 'not allowed'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then raise exception 'no_user'; end if;
  if uid = auth.uid() then raise exception 'self'; end if;
  if p_role = 'none' then delete from public.admins where user_id = uid;
  else insert into public.admins (user_id, role) values (uid, p_role)
       on conflict (user_id) do update set role = excluded.role;
  end if;
end $$;

revoke execute on function public.is_manager(), public.list_admins(), public.set_admin(text,text) from public, anon;
grant execute on function public.is_manager(), public.list_admins(), public.set_admin(text,text) to authenticated;

alter table public.items enable row level security;
alter table public.settings enable row level security;
grant select on public.items, public.settings to anon, authenticated;
grant insert, update, delete on public.items to authenticated;
grant update on public.settings to authenticated;
grant delete on public.requests to authenticated;

drop policy if exists "read active items" on public.items;
create policy "read active items" on public.items for select to anon, authenticated using (active);
drop policy if exists "manager items" on public.items;
create policy "manager items" on public.items for all to authenticated using (public.is_manager()) with check (public.is_manager());
drop policy if exists "read settings" on public.settings;
create policy "read settings" on public.settings for select to anon, authenticated using (true);
drop policy if exists "manager settings" on public.settings;
create policy "manager settings" on public.settings for update to authenticated using (public.is_manager()) with check (public.is_manager());
drop policy if exists "manager deletes" on public.requests;
create policy "manager deletes" on public.requests for delete to authenticated using (public.is_manager());
commit;
