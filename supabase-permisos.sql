-- Permisos por usuario (módulos + acciones) — pegar en Supabase → SQL Editor
alter table public.profiles add column if not exists permissions jsonb not null default '{}'::jsonb;

comment on column public.profiles.permissions is 'Permisos por módulo y acción configurados por ADMIN en Equipo. Ej: {"modules":{"ventas":true,"inventario":false},"actions":{"ventas":{"crear":true,"editar":true,"eliminar":false}}}';
