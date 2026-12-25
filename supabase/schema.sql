-- AstroVaani – Supabase schema
-- Run this once in the Supabase SQL Editor (Dashboard → SQL Editor → New query).
--
-- These tables store the private report submissions and contact messages that
-- were previously held in data/reports.json and data/contacts.json.
-- Row Level Security is enabled with NO public policies, so the anon/public
-- key cannot read or write them. Only the server (using the service-role key)
-- can access the data.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Report submissions
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
    id             uuid primary key default gen_random_uuid(),
    report_ref     text        not null unique,
    created_at     timestamptz not null default now(),
    full_name      text        not null,
    phone          text        not null,
    email          text        not null unique,
    date_of_birth  text        not null,
    time_of_birth  text        not null,
    birthplace     text        not null,
    report_reason  text        not null,
    other_reason   text        not null default '',
    consent        boolean     not null default true,
    report         jsonb       not null
);

create index if not exists reports_email_idx on public.reports (email);
create index if not exists reports_report_ref_idx on public.reports (report_ref);

-- ---------------------------------------------------------------------------
-- Contact messages
-- ---------------------------------------------------------------------------
create table if not exists public.contacts (
    id          text primary key,
    created_at  timestamptz not null default now(),
    name        text        not null,
    email       text        not null,
    message     text        not null
);

-- ---------------------------------------------------------------------------
-- Lock down access: enable RLS and add no policies.
-- The Express backend uses the service-role key, which bypasses RLS.
-- ---------------------------------------------------------------------------
alter table public.reports  enable row level security;
alter table public.contacts enable row level security;
