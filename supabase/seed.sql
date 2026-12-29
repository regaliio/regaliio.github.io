-- =============================================================================
-- REGALIO v2 — Datos de ejemplo iniciales (Regalio Navidad 2026)
-- Nota: Sin asignaciones ni claves previas. Comparte el enlace del grupo
-- (#/g/NAV26) para que cada persona cree su clave privada E2EE en su móvil.
-- =============================================================================

with new_draw as (
  insert into public.draws (name, join_code, event_date, budget_text, notes, is_drawn)
  values (
    'Regalio Navidad 2026',
    'NAV26',
    '2027-01-06',
    '25 € - 30 €',
    'Nos vemos el día de Reyes a las 12:00 en casa de los abuelos. ¡Traed el regalo envuelto sin nombre, solo con una pista!',
    false
  )
  returning id
)
insert into public.participants (draw_id, name, phone)
select new_draw.id, p.name, p.phone
from new_draw
cross join (
  values
    ('Abuela Carmen', '+34600111001'),
    ('Abuelo Paco', '+34600111002'),
    ('Elena', '+34600111003'),
    ('Marcos', '+34600111004'),
    ('Lucía', '+34600111005'),
    ('Javier', '+34600111006'),
    ('Sofía', '+34600111007'),
    ('Diego', '+34600111008'),
    ('Paula', '+34600111009'),
    ('Mateo', '+34600111010'),
    ('Clara', '+34600111011')
) as p(name, phone);

insert into public.wishlists (participant_id, draw_id)
select p.id, p.draw_id
from public.participants p
where not exists (
  select 1 from public.wishlists w where w.participant_id = p.id
);
