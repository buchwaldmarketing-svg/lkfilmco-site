-- The Christmas Giveaway: tables for entries, calendar dates, rate limits and the audit log.
-- Run once in Supabase > SQL Editor. Safe to re-run.
-- Row Level Security is ON with NO policies, so the public anon key can read or write nothing.
-- Only the server (service role key, stored in Vercel env vars) can touch these tables.

create extension if not exists pgcrypto;

create table if not exists public.xmas_entries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  first_name text not null,
  last_name text not null,
  partner_name text,
  email text not null,
  email_norm text not null,
  phone text,
  wedding_date date not null,
  venue text not null,
  has_videographer text not null check (has_videographer in ('yes', 'no')),
  budget text,
  instagram text,
  story text,
  rules_accepted_at timestamptz not null,
  email_consent boolean not null default false,
  email_consent_at timestamptz,
  sms_consent boolean not null default false,
  sms_consent_at timestamptz,
  source text,
  referrer text,
  landing_path text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_term text,
  utm_content text,
  ip_hash text,
  user_agent text,
  status text not null default 'new'
    check (status in ('new', 'qualified', 'contacted', 'offer_requested', 'booked', 'not_a_fit')),
  eligible boolean not null default true,
  ineligible_reason text,
  offer_viewed_at timestamptz,
  offer_requested_at timestamptz,
  booked_at timestamptz,
  booked_with_offer boolean not null default false,
  contract_value numeric(10, 2),
  notes text,
  confirmation_sent boolean not null default false,
  is_test boolean not null default false,
  winner_rank int
);

create unique index if not exists xmas_entries_email_norm_key on public.xmas_entries (email_norm);
create index if not exists xmas_entries_created_at_idx on public.xmas_entries (created_at desc);
create index if not exists xmas_entries_wedding_date_idx on public.xmas_entries (wedding_date);

create table if not exists public.xmas_dates (
  date date primary key,
  status text not null check (status in ('booked', 'held')),
  note text,
  updated_at timestamptz not null default now()
);

create table if not exists public.xmas_attempts (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null,
  ip_hash text not null
);
create index if not exists xmas_attempts_lookup_idx on public.xmas_attempts (kind, ip_hash, at desc);

create table if not exists public.xmas_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  action text not null,
  entry_id uuid,
  detail jsonb
);

alter table public.xmas_entries enable row level security;
alter table public.xmas_dates enable row level security;
alter table public.xmas_attempts enable row level security;
alter table public.xmas_audit enable row level security;

-- No policies on purpose. Also strip default grants from the public roles.
revoke all on public.xmas_entries, public.xmas_dates, public.xmas_attempts, public.xmas_audit from anon, authenticated;
