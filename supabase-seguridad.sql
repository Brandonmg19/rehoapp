-- SEGURIDAD rehoapp — pegar en Supabase → SQL Editor
-- IMPORTANTE: ejecútalo DESPUÉS de crear tu cuenta ADMIN en http://localhost:3000/login
-- (sección "Primera vez: crea tu cuenta Administradora").

-- 1) Buckets públicos de archivos
insert into storage.buckets (id, name, public)
values ('productos','productos',true), ('documentos','documentos',true), ('firmas','firmas',true)
on conflict (id) do nothing;

-- 2) RLS: solo usuarios autenticados (la app filtra además por rol en pantalla)
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_images enable row level security;
alter table public.inventory enable row level security;
alter table public.warehouses enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.customers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.delivery_notes enable row level security;
alter table public.documents enable row level security;
alter table public.inventory_logs enable row level security;
alter table public.profiles enable row level security;
alter table public.invitations enable row level security;

create policy "auth_all_products" on public.products for all to authenticated using (true) with check (true);
create policy "auth_all_product_variants" on public.product_variants for all to authenticated using (true) with check (true);
create policy "auth_all_product_images" on public.product_images for all to authenticated using (true) with check (true);
create policy "auth_all_inventory" on public.inventory for all to authenticated using (true) with check (true);
create policy "auth_all_warehouses" on public.warehouses for all to authenticated using (true) with check (true);
create policy "auth_all_categories" on public.categories for all to authenticated using (true) with check (true);
create policy "auth_all_brands" on public.brands for all to authenticated using (true) with check (true);
create policy "auth_all_customers" on public.customers for all to authenticated using (true) with check (true);
create policy "auth_all_sales" on public.sales for all to authenticated using (true) with check (true);
create policy "auth_all_sale_items" on public.sale_items for all to authenticated using (true) with check (true);
create policy "auth_all_delivery_notes" on public.delivery_notes for all to authenticated using (true) with check (true);
create policy "auth_all_documents" on public.documents for all to authenticated using (true) with check (true);
create policy "auth_all_inventory_logs" on public.inventory_logs for all to authenticated using (true) with check (true);
create policy "auth_all_profiles" on public.profiles for all to authenticated using (true) with check (true);
create policy "auth_all_invitations" on public.invitations for all to authenticated using (true) with check (true);
