begin;
create table if not exists public.openmusic_state (
  id text primary key check (id = 'primary'),
  ciphertext text not null,
  updated_at timestamptz not null default now()
);
alter table public.openmusic_state enable row level security;
revoke all on table public.openmusic_state from public, anon, authenticated;
grant select, insert, update, delete on table public.openmusic_state to service_role;
commit;
