-- Mi Frigo: tablas, seguridad (RLS) y funciones
-- Todo lleva el prefijo frigo_ para no mezclarse con otras apps del mismo proyecto.

create table if not exists public.frigo_hogares (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 60),
  codigo text not null unique,
  creado_por uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.frigo_miembros (
  hogar_id uuid not null references public.frigo_hogares(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  nombre text,
  created_at timestamptz not null default now(),
  primary key (hogar_id, user_id)
);

create table if not exists public.frigo_productos (
  id uuid primary key default gen_random_uuid(),
  hogar_id uuid not null references public.frigo_hogares(id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 80),
  cantidad numeric not null default 1,
  unidad text not null default 'ud',
  cat text not null default 'otr',
  emoji text not null default '🍱',
  created_at timestamptz not null default now()
);

create table if not exists public.frigo_compra (
  id uuid primary key default gen_random_uuid(),
  hogar_id uuid not null references public.frigo_hogares(id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 80),
  cantidad text not null default '',
  estado text not null default 'pendiente' check (estado in ('pendiente','comprado')),
  cat text not null default 'otr',
  emoji text not null default '🍱',
  created_at timestamptz not null default now()
);

create table if not exists public.frigo_plan (
  hogar_id uuid not null references public.frigo_hogares(id) on delete cascade,
  fecha date not null,
  comida text not null check (comida in ('desayuno','comida','cena')),
  texto text not null default '',
  primary key (hogar_id, fecha, comida)
);

create index if not exists frigo_miembros_user on public.frigo_miembros(user_id);
create index if not exists frigo_productos_hogar on public.frigo_productos(hogar_id);
create index if not exists frigo_compra_hogar on public.frigo_compra(hogar_id);

-- ¿El usuario que hace la consulta es miembro de ese frigo?
create or replace function public.frigo_es_miembro(h uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.frigo_miembros m where m.hogar_id = h and m.user_id = auth.uid());
$$;

alter table public.frigo_hogares enable row level security;
alter table public.frigo_miembros enable row level security;
alter table public.frigo_productos enable row level security;
alter table public.frigo_compra enable row level security;
alter table public.frigo_plan enable row level security;

create policy "ver mis frigos" on public.frigo_hogares for select to authenticated using (public.frigo_es_miembro(id));
create policy "renombrar mis frigos" on public.frigo_hogares for update to authenticated using (public.frigo_es_miembro(id)) with check (public.frigo_es_miembro(id));
create policy "ver miembros" on public.frigo_miembros for select to authenticated using (public.frigo_es_miembro(hogar_id));
create policy "salir de un frigo" on public.frigo_miembros for delete to authenticated using (user_id = auth.uid());
create policy "productos del frigo" on public.frigo_productos for all to authenticated using (public.frigo_es_miembro(hogar_id)) with check (public.frigo_es_miembro(hogar_id));
create policy "lista de la compra" on public.frigo_compra for all to authenticated using (public.frigo_es_miembro(hogar_id)) with check (public.frigo_es_miembro(hogar_id));
create policy "plan semanal" on public.frigo_plan for all to authenticated using (public.frigo_es_miembro(hogar_id)) with check (public.frigo_es_miembro(hogar_id));

-- Crear un frigo nuevo (con código para invitar)
create or replace function public.frigo_crear_hogar(p_nombre text, p_mi_nombre text default null)
returns public.frigo_hogares language plpgsql security definer set search_path = '' as $$
declare
  v_codigo text;
  v_h public.frigo_hogares;
  letras constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if auth.uid() is null then raise exception 'Tienes que iniciar sesión'; end if;
  loop
    v_codigo := '';
    for i in 1..6 loop
      v_codigo := v_codigo || substr(letras, 1 + floor(random() * length(letras))::int, 1);
    end loop;
    exit when not exists (select 1 from public.frigo_hogares where codigo = v_codigo);
  end loop;
  insert into public.frigo_hogares(nombre, codigo, creado_por)
    values (left(coalesce(nullif(trim(p_nombre), ''), 'Mi frigo'), 60), v_codigo, auth.uid())
    returning * into v_h;
  insert into public.frigo_miembros(hogar_id, user_id, nombre) values (v_h.id, auth.uid(), p_mi_nombre);
  return v_h;
end $$;

-- Unirse a un frigo con su código
create or replace function public.frigo_unirse(p_codigo text, p_mi_nombre text default null)
returns public.frigo_hogares language plpgsql security definer set search_path = '' as $$
declare v_h public.frigo_hogares;
begin
  if auth.uid() is null then raise exception 'Tienes que iniciar sesión'; end if;
  select * into v_h from public.frigo_hogares where codigo = upper(replace(trim(p_codigo), '-', ''));
  if v_h.id is null then raise exception 'No existe ningún frigo con ese código'; end if;
  insert into public.frigo_miembros(hogar_id, user_id, nombre) values (v_h.id, auth.uid(), p_mi_nombre)
    on conflict do nothing;
  return v_h;
end $$;

revoke all on function public.frigo_es_miembro(uuid) from public, anon;
revoke all on function public.frigo_crear_hogar(text, text) from public, anon;
revoke all on function public.frigo_unirse(text, text) from public, anon;
grant execute on function public.frigo_es_miembro(uuid) to authenticated;
grant execute on function public.frigo_crear_hogar(text, text) to authenticated;
grant execute on function public.frigo_unirse(text, text) to authenticated;

-- Sincronización en directo
alter publication supabase_realtime add table public.frigo_productos, public.frigo_compra, public.frigo_plan;

-- Permisos de las tablas para usuarios con sesión (la seguridad fina la hacen las políticas RLS)
grant select, update on public.frigo_hogares to authenticated;
grant select, delete on public.frigo_miembros to authenticated;
grant select, insert, update, delete on public.frigo_productos, public.frigo_compra, public.frigo_plan to authenticated;

-- Marca del producto (opcional)
alter table public.frigo_productos add column if not exists marca text not null default '' check (char_length(marca) <= 60);
alter table public.frigo_compra add column if not exists marca text not null default '' check (char_length(marca) <= 60);

-- Web de la marca (para mostrar su logo)
alter table public.frigo_productos add column if not exists marca_web text not null default '' check (char_length(marca_web) <= 100);
alter table public.frigo_compra add column if not exists marca_web text not null default '' check (char_length(marca_web) <= 100);

-- Foto del producto (de Open Food Facts; '-' = buscada y sin foto)
alter table public.frigo_productos add column if not exists foto text not null default '' check (char_length(foto) <= 300);
alter table public.frigo_compra add column if not exists foto text not null default '' check (char_length(foto) <= 300);
