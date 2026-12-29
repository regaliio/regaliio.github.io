-- =============================================================================
-- REGALIO v2 — Esquema PostgreSQL de Conocimiento Cero (Zero-Knowledge E2EE)
-- Garantía: NO existe columna receiver_id en texto plano.
-- Ni el administrador ni la propia base de datos pueden leer a quién regala
-- cada participante. Cada sobre se cifra con la clave pública ECDH P-256 del
-- participante y se descifra exclusivamente en su dispositivo con su PIN.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. SORTEOS (Draws)
-- - join_code: código corto único del GRUPO (no es un secreto individual).
-- - draw_commitment: hash SHA-256 de los sobres cifrados (evita manipulación).
-- -----------------------------------------------------------------------------
create table if not exists public.draws (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  join_code text not null unique check (join_code ~ '^[A-Z0-9]{5,10}$'),
  event_date date not null,
  budget_text text not null default '' check (char_length(budget_text) <= 80),
  notes text not null default '' check (char_length(notes) <= 1000),
  is_drawn boolean not null default false,
  drawn_at timestamptz null,
  draw_commitment text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_draws_join_code on public.draws(join_code);

-- -----------------------------------------------------------------------------
-- 2. PARTICIPANTES (Participants)
-- Sin códigos emitidos por el administrador: cada participante reclama su perfil
-- desde el enlace único del grupo y genera su propia identidad E2EE + PIN.
-- - public_key: clave pública ECDH P-256 (JWK) usada para cifrar su sobre.
-- - encrypted_private_key: copia cifrada con AES-GCM de su clave privada
--   (envuelta con un PBKDF2 derivado de su PIN en su navegador; nunca legible
--   por el servidor). Permite recuperar el acceso si cambia de móvil.
-- - pin_verifier_hash: hash con salt del servidor sobre el verificador PBKDF2.
-- -----------------------------------------------------------------------------
create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null references public.draws(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  phone text not null default '' check (char_length(phone) <= 32),
  is_claimed boolean not null default false,
  claimed_at timestamptz null,
  public_key jsonb null,
  encrypted_private_key text null,
  key_salt text null,
  key_iv text null,
  pin_verifier_hash text null,
  has_revealed_assignment boolean not null default false,
  revealed_at timestamptz null,
  elf_points integer not null default 0 check (elf_points >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, draw_id)
);

create index if not exists idx_participants_draw_id on public.participants(draw_id);

-- -----------------------------------------------------------------------------
-- 3. ASIGNACIONES CIFRADAS (Assignments — ZERO-KNOWLEDGE)
-- NO existe columna receiver_id. Solo el sobre cifrado ECDH P-256 + AES-GCM
-- legible exclusivamente por la clave privada del titular (giver_id).
-- -----------------------------------------------------------------------------
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null references public.draws(id) on delete cascade,
  giver_id uuid not null,
  ephemeral_public_key jsonb not null,
  iv text not null,
  ciphertext text not null,
  created_at timestamptz not null default now(),
  constraint assignments_unique_giver unique (draw_id, giver_id),
  constraint assignments_giver_same_draw foreign key (giver_id, draw_id)
    references public.participants(id, draw_id) on delete cascade
);

create index if not exists idx_assignments_draw_id on public.assignments(draw_id);

-- -----------------------------------------------------------------------------
-- 4. LISTAS DE DESEOS (Wishlists)
-- -----------------------------------------------------------------------------
create table if not exists public.wishlists (
  participant_id uuid primary key references public.participants(id) on delete cascade,
  draw_id uuid not null references public.draws(id) on delete cascade,
  gustos jsonb not null default '[]'::jsonb check (jsonb_typeof(gustos) = 'array'),
  ideas jsonb not null default '[]'::jsonb check (jsonb_typeof(ideas) = 'array'),
  tallas jsonb not null default '{"ropa":"","calzado":"","notas":""}'::jsonb check (jsonb_typeof(tallas) = 'object'),
  no_quiero jsonb not null default '[]'::jsonb check (jsonb_typeof(no_quiero) = 'array'),
  updated_at timestamptz not null default now(),
  constraint wishlists_same_draw foreign key (participant_id, draw_id)
    references public.participants(id, draw_id) on delete cascade
);

create index if not exists idx_wishlists_draw_id on public.wishlists(draw_id);

-- -----------------------------------------------------------------------------
-- 5. ELFOS CAPTURADOS (Gamificación)
-- -----------------------------------------------------------------------------
create table if not exists public.elf_catches (
  id uuid primary key default gen_random_uuid(),
  draw_id uuid not null references public.draws(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  elf_key text not null check (char_length(elf_key) between 2 and 64),
  points integer not null check (points between 1 and 100),
  caught_at timestamptz not null default now(),
  unique (participant_id, elf_key)
);

create index if not exists idx_elf_catches_draw_id on public.elf_catches(draw_id);

-- -----------------------------------------------------------------------------
-- 6. SESIONES OPACAS (Sessions)
-- -----------------------------------------------------------------------------
create table if not exists public.sessions (
  token_hash text primary key,
  role text not null check (role in ('participant', 'admin')),
  participant_id uuid null references public.participants(id) on delete cascade,
  draw_id uuid null references public.draws(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint sessions_role_consistency check (
    (role = 'admin' and participant_id is null) or
    (role = 'participant' and participant_id is not null and draw_id is not null)
  )
);

create index if not exists idx_sessions_expires_at on public.sessions(expires_at);

-- -----------------------------------------------------------------------------
-- 7. PROTECCIÓN CONTRA FUERZA BRUTA (Rate Limiting)
-- -----------------------------------------------------------------------------
create table if not exists public.login_attempts (
  bucket text primary key,
  attempts integer not null default 0,
  window_start timestamptz not null default now(),
  locked_until timestamptz null
);

-- -----------------------------------------------------------------------------
-- TRIGGERS DE INTEGRIDAD
-- -----------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_draws_updated_at on public.draws;
create trigger trg_draws_updated_at
  before update on public.draws
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_participants_updated_at on public.participants;
create trigger trg_participants_updated_at
  before update on public.participants
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_wishlists_updated_at on public.wishlists;
create trigger trg_wishlists_updated_at
  before update on public.wishlists
  for each row execute function public.touch_updated_at();

-- Bloqueo estricto de nombres, lista y claves públicas tras el sorteo.
create or replace function public.enforce_post_draw_participant_lock()
returns trigger
language plpgsql
as $$
declare
  v_is_drawn boolean;
begin
  select is_drawn into v_is_drawn from public.draws where id = coalesce(new.draw_id, old.draw_id);

  if v_is_drawn then
    if tg_op = 'INSERT' then
      raise exception 'No se pueden añadir participantes una vez realizado el sorteo.';
    elsif tg_op = 'DELETE' then
      if exists (select 1 from public.draws where id = old.draw_id) then
        raise exception 'No se pueden eliminar participantes una vez realizado el sorteo.';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.name is distinct from old.name then
        raise exception 'El nombre del participante está bloqueado tras el sorteo.';
      end if;
      if new.draw_id is distinct from old.draw_id then
        raise exception 'No se puede mover un participante entre sorteos.';
      end if;
      if new.public_key is distinct from old.public_key then
        raise exception 'La clave pública E2EE es inmutable tras el sorteo.';
      end if;
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_participants_lock_after_draw on public.participants;
create trigger trg_participants_lock_after_draw
  before insert or update or delete on public.participants
  for each row execute function public.enforce_post_draw_participant_lock();

-- Asignaciones cifradas inmutables una vez generadas
create or replace function public.prevent_assignment_update()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Las asignaciones cifradas del sorteo son inmutables.';
end;
$$;

drop trigger if exists trg_assignments_immutable on public.assignments;
create trigger trg_assignments_immutable
  before update on public.assignments
  for each row execute function public.prevent_assignment_update();

-- -----------------------------------------------------------------------------
-- SEGURIDAD RLS — DENY BY DEFAULT
-- -----------------------------------------------------------------------------
alter table public.draws enable row level security;
alter table public.draws force row level security;

alter table public.participants enable row level security;
alter table public.participants force row level security;

alter table public.assignments enable row level security;
alter table public.assignments force row level security;

alter table public.wishlists enable row level security;
alter table public.wishlists force row level security;

alter table public.elf_catches enable row level security;
alter table public.elf_catches force row level security;

alter table public.sessions enable row level security;
alter table public.sessions force row level security;

alter table public.login_attempts enable row level security;
alter table public.login_attempts force row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;
