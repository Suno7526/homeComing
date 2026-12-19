-- M1: 기본 스키마
-- 근거: docs/plan.md 3절, docs/data-sources.md 7절 (실측 응답 구조)
-- 공고 1 : 단지 N : 주택형 N, 일정은 회차 배열. 진행 상태(접수예정/중/마감)는 저장하지 않고 일정으로 계산한다.

-- ───────────────────────── 공통 ─────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create type public.notice_source as enum ('myhome', 'lh', 'sh', 'gh', 'seoul_youth', 'etc');
create type public.notice_category as enum ('rent', 'sale');
create type public.schedule_kind as enum ('fixed', 'rolling', 'until_notice', 'tbd');
create type public.round_kind as enum ('subscription', 'document_target_announce', 'documents', 'winner', 'contract', 'other');
create type public.supply_kind as enum ('regular', 'waitlist', 'remaining', 'rolling');
create type public.file_kind as enum ('pdf', 'hwp', 'image', 'other');

-- ───────────────────────── 공고 카탈로그 ─────────────────────────
create table public.notices (
  id uuid primary key default gen_random_uuid(),
  source public.notice_source not null,
  source_notice_id text not null,
  -- LH 공고와 매칭하기 위한 PAN_ID (마이홈 url의 panId 또는 LH 목록의 PAN_ID)
  lh_pan_id text,
  agency_name text not null,
  title text not null,
  category public.notice_category not null,
  supply_type text,            -- 행복주택, 국민임대, 매입임대, 공공분양 …
  house_type text,             -- 아파트, 다가구주택 …
  is_correction boolean not null default false,
  previous_notice_id uuid references public.notices (id) on delete set null,
  announce_date date,
  schedule_kind public.schedule_kind not null default 'fixed',
  early_close_possible boolean not null default false,
  region_sido text,
  region_sigungu text,
  detail_url text,
  mobile_url text,
  contact text,
  raw jsonb not null default '{}'::jsonb,
  content_hash text,           -- 변경 감지용
  first_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notices_source_unique unique (source, source_notice_id)
);
create index notices_lh_pan_id_idx on public.notices (lh_pan_id) where lh_pan_id is not null;
create index notices_region_idx on public.notices (region_sido, region_sigungu);
create index notices_announce_date_idx on public.notices (announce_date desc);
create trigger notices_set_updated_at before update on public.notices
  for each row execute function public.set_updated_at();

create table public.notice_units (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.notices (id) on delete cascade,
  source_unit_key text not null,   -- 마이홈 houseSn, LH 단지명 등
  complex_name text,
  address text,
  region_sido text,
  region_sigungu text,
  pnu text,
  lat double precision,
  lng double precision,
  heating text,
  total_households integer check (total_households >= 0),
  supply_count integer check (supply_count >= 0),
  supply_unit text,                -- 세대 / 호 / 명
  supply_kind public.supply_kind not null default 'regular',
  move_in_expected text,
  constraint notice_units_unique unique (notice_id, source_unit_key)
);
create index notice_units_notice_idx on public.notice_units (notice_id);

create table public.notice_house_types (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.notices (id) on delete cascade,
  unit_id uuid references public.notice_units (id) on delete cascade,
  house_type_name text not null,
  exclusive_area numeric(8, 2) check (exclusive_area > 0),
  supply_area numeric(8, 2) check (supply_area > 0),
  households integer check (households >= 0),
  supply_households integer check (supply_households >= 0),
  -- 금액(원). 숫자로 못 읽으면 null + amount_note("공고문 참조")
  deposit bigint check (deposit >= 0),
  monthly_rent bigint check (monthly_rent >= 0),
  sale_price bigint check (sale_price >= 0),
  amount_note text
);
create index notice_house_types_notice_idx on public.notice_house_types (notice_id);

create table public.notice_rounds (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.notices (id) on delete cascade,
  kind public.round_kind not null,
  label text,                      -- "1·2순위", "2회차" …
  starts_at timestamptz,
  ends_at timestamptz,
  raw_text text,
  sort_order smallint not null default 0,
  constraint notice_rounds_range check (ends_at is null or starts_at is null or ends_at >= starts_at)
);
create index notice_rounds_notice_idx on public.notice_rounds (notice_id, sort_order);
create index notice_rounds_starts_idx on public.notice_rounds (kind, starts_at);

create table public.notice_files (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.notices (id) on delete cascade,
  kind public.file_kind not null,
  name text,
  url text not null,
  constraint notice_files_unique unique (notice_id, url)
);

create table public.notice_eligibility (
  notice_id uuid primary key references public.notices (id) on delete cascade,
  target_groups text[] not null default '{}',   -- youth, newlywed, elderly, multi_child, general …
  age_min smallint check (age_min between 0 and 120),
  age_max smallint check (age_max between 0 and 120),
  income_limit_pct smallint check (income_limit_pct between 0 and 1000), -- 도시근로자 월평균소득 대비 %
  asset_limit bigint check (asset_limit >= 0),
  car_asset_limit bigint check (car_asset_limit >= 0),
  homeless_required boolean,
  subscription_account_required boolean,
  subscription_months_min smallint check (subscription_months_min >= 0),
  residence_region_required text[],
  marriage_years_max smallint check (marriage_years_max >= 0),
  children_min smallint check (children_min >= 0),
  raw_text text,
  parse_confidence numeric(3, 2) check (parse_confidence between 0 and 1),
  parsed_at timestamptz,
  constraint notice_eligibility_age check (age_max is null or age_min is null or age_max >= age_min)
);

-- 서버 전용: 일정 변경 이력 (예약 푸시 재계산 근거)
create table public.notice_schedule_changes (
  id bigint generated always as identity primary key,
  notice_id uuid not null references public.notices (id) on delete cascade,
  before jsonb,
  after jsonb,
  detected_at timestamptz not null default now()
);
create index notice_schedule_changes_notice_idx on public.notice_schedule_changes (notice_id, detected_at desc);

-- ───────────────────────── 사용자 데이터 (민감정보: 구간값만) ─────────────────────────
create type public.marital_status as enum ('single', 'married', 'engaged', 'other');

create table public.user_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 20),
  birth_year smallint check (birth_year between 1900 and 2100),
  household_size smallint check (household_size between 1 and 20),
  -- 도시근로자 월평균소득 대비 % 구간 상한 (예: 50, 70, 100, 120, 150, 999=초과)
  monthly_income_bracket smallint check (monthly_income_bracket between 0 and 999),
  -- 만 원 단위 구간 상한
  total_assets_bracket integer check (total_assets_bracket >= 0),
  car_value_bracket integer check (car_value_bracket >= 0),
  is_homeless boolean,
  homeless_years smallint check (homeless_years between 0 and 100),
  marital_status public.marital_status,
  marriage_years smallint check (marriage_years between 0 and 100),
  children_count smallint check (children_count between 0 and 20),
  has_subscription_account boolean,
  subscription_months smallint check (subscription_months between 0 and 1200),
  residence_sido text,
  residence_sigungu text,
  preferred_regions text[] not null default '{}',
  preferred_types text[] not null default '{}',
  budget_deposit_max bigint check (budget_deposit_max >= 0),
  budget_rent_max integer check (budget_rent_max >= 0),
  area_min numeric(6, 2) check (area_min >= 0),
  area_max numeric(6, 2) check (area_max >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger user_profiles_set_updated_at before update on public.user_profiles
  for each row execute function public.set_updated_at();

create type public.user_event_type as enum ('view', 'bookmark', 'unbookmark', 'dismiss', 'push_open', 'apply_click', 'compare');

create table public.user_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  notice_id uuid not null references public.notices (id) on delete cascade,
  type public.user_event_type not null,
  created_at timestamptz not null default now()
);
create index user_events_user_idx on public.user_events (user_id, created_at desc);

create table public.bookmarks (
  user_id uuid not null references auth.users (id) on delete cascade,
  notice_id uuid not null references public.notices (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, notice_id)
);

-- ───────────────────────── 푸시 ─────────────────────────
create type public.push_offset as enum ('d3', 'd1', 'd0', 'close_d1');
create type public.push_kind as enum ('d3', 'd1', 'd0', 'close_d1', 'schedule_changed', 'cancelled', 'digest');
create type public.push_status as enum ('pending', 'sent', 'failed', 'cancelled');

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  expo_token text not null unique check (expo_token like 'ExponentPushToken[%]' or expo_token like 'ExpoPushToken[%]'),
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  disabled_at timestamptz
);
create index push_tokens_user_idx on public.push_tokens (user_id) where disabled_at is null;

create table public.push_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  default_offsets public.push_offset[] not null default '{d1,d0,close_d1}',
  weekly_digest boolean not null default false,
  marketing_consent boolean not null default false,
  marketing_consent_at timestamptz,
  updated_at timestamptz not null default now()
);
create trigger push_preferences_set_updated_at before update on public.push_preferences
  for each row execute function public.set_updated_at();

create table public.push_subscriptions (
  user_id uuid not null references auth.users (id) on delete cascade,
  notice_id uuid not null references public.notices (id) on delete cascade,
  -- null이면 push_preferences.default_offsets를 따른다
  offsets public.push_offset[],
  created_at timestamptz not null default now(),
  primary key (user_id, notice_id)
);
create index push_subscriptions_notice_idx on public.push_subscriptions (notice_id);

-- 서버가 계산·발송한다. 클라이언트는 자기 것만 읽는다.
create table public.scheduled_pushes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  notice_id uuid not null references public.notices (id) on delete cascade,
  round_id uuid references public.notice_rounds (id) on delete cascade,
  kind public.push_kind not null,
  send_at timestamptz not null,
  status public.push_status not null default 'pending',
  ticket_id text,
  receipt_status text,
  error text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
-- 같은 알림이 두 번 예약되지 않게 (round_id null도 같은 값으로 취급)
create unique index scheduled_pushes_dedupe_idx
  on public.scheduled_pushes (user_id, notice_id, kind, round_id) nulls not distinct
  where status in ('pending', 'sent');
create index scheduled_pushes_due_idx on public.scheduled_pushes (send_at) where status = 'pending';
