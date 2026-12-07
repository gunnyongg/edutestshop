-- 배움상점 DB 스키마 (Supabase SQL Editor에 그대로 붙여 넣고 Run)
-- 원칙
--  1) 이메일은 Supabase 인증(auth.users)에만 있고, 아래 테이블에는 무작위 회원번호(UUID)만 저장
--  2) 비밀번호·카드정보·이름·연락처는 저장하지 않음
--  3) 행 단위 보안(RLS): 로그인한 회원은 자기 행만 읽기. 구매·멤버십은 서버(시크릿 키)만 기록
--  4) 회원 탈퇴(auth 사용자 삭제) 시 모든 기록이 함께 삭제(on delete cascade)

create table if not exists public.purchases (
  user_id    uuid not null references auth.users(id) on delete cascade,
  course_id  text not null check (course_id ~ '^c[0-9]{2,3}$'),
  source     text not null check (source in ('구매', '멤버십')),
  order_no   text check (char_length(order_no) <= 40),
  created_at timestamptz not null default now(),
  primary key (user_id, course_id)
);

create table if not exists public.memberships (
  user_id             uuid primary key references auth.users(id) on delete cascade,
  plan                text not null check (plan in ('basic', 'pro', 'all')),
  status              text not null check (char_length(status) <= 30),
  stripe_subscription text unique,
  updated_at          timestamptz not null default now()
);

create table if not exists public.progress (
  user_id    uuid not null references auth.users(id) on delete cascade,
  course_id  text not null check (course_id ~ '^c[0-9]{2,3}$'),
  done       smallint[] not null default '{}' check (cardinality(done) <= 100),
  updated_at timestamptz not null default now(),
  primary key (user_id, course_id)
);

alter table public.purchases   enable row level security;
alter table public.memberships enable row level security;
alter table public.progress    enable row level security;

-- 비로그인(anon) 사용자는 어떤 테이블도 못 봄
revoke all on public.purchases, public.memberships, public.progress from anon;
-- 로그인 사용자: 구매·멤버십은 읽기만, 진도는 자기 것만 읽고 쓰기
revoke all on public.purchases, public.memberships, public.progress from authenticated;
grant select on public.purchases, public.memberships to authenticated;
grant select, insert, update, delete on public.progress to authenticated;

drop policy if exists "own purchases" on public.purchases;
create policy "own purchases" on public.purchases
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "own membership" on public.memberships;
create policy "own membership" on public.memberships
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "own progress" on public.progress;
create policy "own progress" on public.progress
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
