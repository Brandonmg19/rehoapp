"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import BarcodeScanner from "@/components/BarcodeScanner";
import { useAuth } from "@/components/AuthGuard";

type Product = { id: string; name: string; sku_base: string; description: string | null; tax_rate: number; category_id: string | null; brand_id: string | null };
type Variant = { id: string; product_id: string; sku_variant: string; variant_name: string | null; purchase_price: number; sale_price: number };
type InventoryRow = { id: string; variant_id: string; warehouse_id: string; quantity: number; min_stock: number };
type Warehouse = { id: string; name: string; location: string | null; is_main: boolean };
type Category = { id: string; name: string };
type Brand = { id: string; name: string };
type ImageRow = { id: string; variant_id: string; url: string; is_primary: boolean };

type Row = {
  variant: Variant;
  product: Product;
  categoryName: string;
  brandName: string;
  imageUrl: string;
  stock: number;
  minStock: number;
  inventoryId: string | null;
  warehouseId: string | null;
};

const emptyForm = {
  name: "", description: "", tax_rate: "16", category_id: "", newCategory: "", brand_id: "", newBrand: "",
  variant_name: "", sku_variant: "", purchase_price: "0", sale_price: "0",
  warehouse_id: "", quantity: "0", min_stock: "5", image_url: "",
};

export default function InventarioManager() {
  const { can } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [inventory, setInventory] = useState<InventoryRow[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [images, setImages] = useState<ImageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [warehouseName, setWarehouseName] = useState("Almacén principal");
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterStatus, setFilterStatus] = useState("todos");
  const [form, setForm] = useState(emptyForm);
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [importSummary, setImportSummary] = useState("");
  const [scanMsg, setScanMsg] = useState("");

  function handleScanCode(code: string) {
    setShowScanner(false);
    const found = rows.find((r) => r.variant.sku_variant === code);
    if (found) {
      startEdit(found);
      setScanMsg(`✓ Código ${code} reconocido: "${found.product.name}" cargado en el formulario. Revisa los datos y presiona «Guardar cambios».`);
    } else {
      setEditingVariantId(null);
      setForm({ ...emptyForm, sku_variant: code, warehouse_id: form.warehouse_id });
      setScanMsg(`Código ${code} escaneado: aún no existe en tu inventario. Completa nombre, precios y stock, luego presiona «Crear producto» para guardarlo.`);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const load = useCallback(async () => {
    setLoading(true);
    const [p, v, i, w, c, b, im] = await Promise.all([
      supabase.from("products").select("*").order("name"),
      supabase.from("product_variants").select("*"),
      supabase.from("inventory").select("*"),
      supabase.from("warehouses").select("*").order("name"),
      supabase.from("categories").select("*").order("name"),
      supabase.from("brands").select("*").order("name"),
      supabase.from("product_images").select("*"),
    ]);
    const firstError = [p, v, i, w, c, b, im].find((r) => r.error)?.error;
    if (firstError) setError(firstError.message);
    else setError("");
    setProducts((p.data ?? []) as Product[]);
    setVariants((v.data ?? []) as Variant[]);
    setInventory((i.data ?? []) as InventoryRow[]);
    setWarehouses((w.data ?? []) as Warehouse[]);
    setCategories((c.data ?? []) as Category[]);
    setBrands((b.data ?? []) as Brand[]);
    setImages((im.data ?? []) as ImageRow[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!form.warehouse_id && warehouses.length > 0) {
      const main = warehouses.find((w) => w.is_main) ?? warehouses[0];
      setForm((f) => ({ ...f, warehouse_id: main.id }));
    }
  }, [warehouses, form.warehouse_id]);

  const rows: Row[] = useMemo(() => {
    const productById = new Map(products.map((p) => [p.id, p]));
    const categoryById = new Map(categories.map((c) => [c.id, c.name]));
    const brandById = new Map(brands.map((b) => [b.id, b.name]));
    return variants.map((variant) => {
      const product = productById.get(variant.product_id)!;
      const inv = inventory.filter((x) => x.variant_id === variant.id);
      const img = images.find((x) => x.variant_id === variant.id && x.is_primary) ?? images.find((x) => x.variant_id === variant.id);
      return {
        variant, product,
        categoryName: product?.category_id ? categoryById.get(product.category_id) ?? "—" : "—",
        brandName: product?.brand_id ? brandById.get(product.brand_id) ?? "—" : "—",
        imageUrl: img?.url ?? "",
        stock: inv.reduce((sum, x) => sum + x.quantity, 0),
        minStock: inv.reduce((sum, x) => sum + x.min_stock, 0) || 5,
        inventoryId: inv[0]?.id ?? null,
        warehouseId: inv[0]?.warehouse_id ?? null,
      };
    }).filter((r) => r.product);
  }, [products, variants, inventory, categories, brands, images]);

  const filtered = rows.filter((r) => {
    const q = search.toLowerCase();
    const matchSearch = !q || r.product.name.toLowerCase().includes(q) || r.variant.sku_variant.toLowerCase().includes(q) || (r.variant.variant_name ?? "").toLowerCase().includes(q);
    const matchCategory = !filterCategory || r.categoryName === filterCategory;
    const status = r.stock === 0 ? "agotado" : r.stock <= r.minStock ? "bajo" : "disponible";
    const matchStatus = filterStatus === "todos" || status === filterStatus;
    return matchSearch && matchCategory && matchStatus;
  });

  const totalValue = rows.reduce((sum, r) => sum + r.stock * Number(r.variant.sale_price), 0);
  const outCount = rows.filter((r) => r.stock === 0).length;
  const lowCount = rows.filter((r) => r.stock > 0 && r.stock <= r.minStock).length;

  async function getOrCreateCategory(): Promise<string | null> {
    if (form.newCategory.trim()) {
      const existing = categories.find((c) => c.name.toLowerCase() === form.newCategory.trim().toLowerCase());
      if (existing) return existing.id;
      const { data, error } = await supabase.from("categories").insert({ name: form.newCategory.trim() }).select("id").single();
      if (error) throw new Error(error.message);
      return data.id;
    }
    return form.category_id || null;
  }

  async function getOrCreateBrand(): Promise<string | null> {
    if (form.newBrand.trim()) {
      const existing = brands.find((b) => b.name.toLowerCase() === form.newBrand.trim().toLowerCase());
      if (existing) return existing.id;
      const { data, error } = await supabase.from("brands").insert({ name: form.newBrand.trim() }).select("id").single();
      if (error) throw new Error(error.message);
      return data.id;
    }
    return form.brand_id || null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true); setError("");
    try {
      if (!form.name.trim()) throw new Error("Escribe el nombre del producto.");
      if (!form.sku_variant.trim()) throw new Error("Escribe el código / SKU de la variante.");
      const categoryId = await getOrCreateCategory();
      const brandId = await getOrCreateBrand();
      const quantity = parseInt(form.quantity || "0", 10);
      const minStock = parseInt(form.min_stock || "5", 10);

      let productId: string;
      let variantId: string;

      if (editingVariantId) {
        const current = variants.find((v) => v.id === editingVariantId)!;
        productId = current.product_id; variantId = current.id;
        const { error: pe } = await supabase.from("products").update({
          name: form.name.trim(), description: form.description || null,
          tax_rate: Number(form.tax_rate) || 0, category_id: categoryId, brand_id: brandId,
        }).eq("id", productId);
        if (pe) throw new Error(pe.message);
        const { error: ve } = await supabase.from("product_variants").update({
          sku_variant: form.sku_variant.trim(), variant_name: form.variant_name || null,
          purchase_price: Number(form.purchase_price) || 0, sale_price: Number(form.sale_price) || 0,
        }).eq("id", variantId);
        if (ve) throw new Error(ve.message);
      } else {
        const { data: prod, error: pe } = await supabase.from("products").insert({
          name: form.name.trim(), sku_base: form.sku_variant.trim(), description: form.description || null,
          tax_rate: Number(form.tax_rate) || 0, category_id: categoryId, brand_id: brandId,
        }).select("id").single();
        if (pe) throw new Error(pe.message);
        productId = prod.id;
        const { data: vari, error: ve } = await supabase.from("product_variants").insert({
          product_id: productId, sku_variant: form.sku_variant.trim(), variant_name: form.variant_name || null,
          purchase_price: Number(form.purchase_price) || 0, sale_price: Number(form.sale_price) || 0,
        }).select("id").single();
        if (ve) throw new Error(ve.message);
        variantId = vari.id;
      }

      if (form.warehouse_id) {
        const { error: ie } = await supabase.from("inventory").upsert(
          { variant_id: variantId, warehouse_id: form.warehouse_id, quantity, min_stock: minStock, batch_number: null },
          { onConflict: "variant_id,warehouse_id,batch_number" },
        );
        if (ie) throw new Error(ie.message);
      }

      await supabase.from("product_images").delete().eq("variant_id", variantId);
      if (form.image_url.trim()) {
        const { error: ime } = await supabase.from("product_images").insert({ variant_id: variantId, url: form.image_url.trim(), is_primary: true });
        if (ime) throw new Error(ime.message);
      }

      setForm({ ...emptyForm, warehouse_id: form.warehouse_id });
      setEditingVariantId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar.");
    } finally { setSaving(false); }
  }

  function startEdit(row: Row) {
    setEditingVariantId(row.variant.id);
    setForm({
      name: row.product.name, description: row.product.description ?? "", tax_rate: String(row.product.tax_rate),
      category_id: row.product.category_id ?? "", newCategory: "", brand_id: row.product.brand_id ?? "", newBrand: "",
      variant_name: row.variant.variant_name ?? "", sku_variant: row.variant.sku_variant,
      purchase_price: String(row.variant.purchase_price), sale_price: String(row.variant.sale_price),
      warehouse_id: row.warehouseId ?? warehouses[0]?.id ?? "", quantity: String(row.stock), min_stock: String(row.minStock),
      image_url: row.imageUrl,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDelete(row: Row) {
    if (!window.confirm(`¿Eliminar "${row.product.name}" (${row.variant.sku_variant})? Esto borra también su stock e imagen.`)) return;
    setError("");
    const { error: ve } = await supabase.from("product_variants").delete().eq("id", row.variant.id);
    if (ve) { setError(ve.message); return; }
    const remaining = variants.filter((v) => v.product_id === row.product.id && v.id !== row.variant.id);
    if (remaining.length === 0) await supabase.from("products").delete().eq("id", row.product.id);
    if (editingVariantId === row.variant.id) { setEditingVariantId(null); setForm(emptyForm); }
    await load();
  }

  async function adjustStock(row: Row, delta: number) {
    if (!row.inventoryId) { setError("Este producto no tiene stock asignado a un almacén. Edítalo para asignarle stock."); return; }
    const newQty = Math.max(0, row.stock + delta);
    const { error } = await supabase.from("inventory").update({ quantity: newQty }).eq("id", row.inventoryId);
    if (error) { setError(error.message); return; }
    await load();
  }

  async function createWarehouse(e: React.FormEvent) {
    e.preventDefault();
    if (!warehouseName.trim()) return;
    const { error } = await supabase.from("warehouses").insert({ name: warehouseName.trim(), is_main: warehouses.length === 0 });
    if (error) { setError(error.message); return; }
    await load();
  }

  async function downloadTemplate() {
    const XLSX = await import("xlsx");
    const headers = ["nombre", "sku", "variante", "precio_compra", "precio_venta", "stock", "stock_minimo", "categoria", "marca", "almacen", "descripcion", "imagen_url", "iva"];
    const example = ["Agua 600ml", "SKU-1001", "600ml", "2.50", "4.00", "60", "5", "Bebidas", "", "Almacén principal", "Agua embotellada 600ml", "", "16"];
    const ws = XLSX.utils.aoa_to_sheet([headers, example]);
    ws["!cols"] = headers.map((h) => ({ wch: Math.max(12, h.length + 2) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Productos");
    XLSX.writeFile(wb, "plantilla-productos-rehoapp.xlsx");
  }

  async function importFile(file: File) {
    setError(""); setImportSummary("");
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      if (!rawRows.length) throw new Error("El archivo no tiene filas de datos.");
      const norm = (o: Record<string, unknown>) => {
        const out: Record<string, string> = {};
        Object.entries(o).forEach(([k, v]) => {
          const key = k.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
          out[key] = String(v ?? "").trim();
        });
        return out;
      };
      const catCache = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]));
      const brandCache = new Map(brands.map((b) => [b.name.toLowerCase(), b.id]));
      const whCache = new Map(warehouses.map((w) => [w.name.toLowerCase(), w.id]));
      const defaultWarehouse = warehouses.find((w) => w.is_main)?.id ?? warehouses[0]?.id ?? "";
      let created = 0, updated = 0;
      const errors: string[] = [];

      for (let idx = 0; idx < rawRows.length; idx++) {
        const r = norm(rawRows[idx]);
        const rowNum = idx + 2;
        try {
          const nombre = r.nombre || r.name || r.producto || "";
          const sku = r.sku || r.codigo || r.codigodebarras || "";
          if (!nombre || !sku) throw new Error("falta nombre o sku");
          let categoryId: string | null = null;
          const catName = r.categoria || r.category || "";
          if (catName) {
            const key = catName.toLowerCase();
            if (catCache.has(key)) categoryId = catCache.get(key)!;
            else {
              const { data, error } = await supabase.from("categories").insert({ name: catName }).select("id").single();
              if (error) throw new Error(error.message);
              catCache.set(key, data.id); categoryId = data.id;
            }
          }
          let brandId: string | null = null;
          const brandName = r.marca || r.brand || "";
          if (brandName) {
            const key = brandName.toLowerCase();
            if (brandCache.has(key)) brandId = brandCache.get(key)!;
            else {
              const { data, error } = await supabase.from("brands").insert({ name: brandName }).select("id").single();
              if (error) throw new Error(error.message);
              brandCache.set(key, data.id); brandId = data.id;
            }
          }
          let warehouseId = defaultWarehouse;
          const whName = r.almacen || r.warehouse || "";
          if (whName) {
            const key = whName.toLowerCase();
            if (whCache.has(key)) warehouseId = whCache.get(key)!;
            else {
              const { data, error } = await supabase.from("warehouses").insert({ name: whName }).select("id").single();
              if (error) throw new Error(error.message);
              whCache.set(key, data.id); warehouseId = data.id;
            }
          }
          const purchase = Number(r.preciocompra || r.costo || 0) || 0;
          const sale = Number(r.precioventa || r.precio || 0) || 0;
          const qty = parseInt(r.stock || r.cantidad || "0", 10) || 0;
          const minStock = parseInt(r.stockminimo || "5", 10) || 5;
          const tax = Number(r.iva || 16) || 0;

          const existingProduct = products.find((p) => p.sku_base === sku);
          let productId: string;
          if (existingProduct) {
            productId = existingProduct.id;
            await supabase.from("products").update({ name: nombre, description: r.descripcion || null, tax_rate: tax, category_id: categoryId, brand_id: brandId }).eq("id", productId);
          } else {
            const { data, error } = await supabase.from("products").insert({ name: nombre, sku_base: sku, description: r.descripcion || null, tax_rate: tax, category_id: categoryId, brand_id: brandId }).select("id").single();
            if (error) throw new Error(error.message);
            productId = data.id;
          }

          const existingVariant = variants.find((v) => v.sku_variant === sku);
          let variantId: string;
          if (existingVariant) {
            variantId = existingVariant.id;
            const { error } = await supabase.from("product_variants").update({ variant_name: r.variante || null, purchase_price: purchase, sale_price: sale }).eq("id", variantId);
            if (error) throw new Error(error.message);
            updated++;
          } else {
            const { data, error } = await supabase.from("product_variants").insert({ product_id: productId, sku_variant: sku, variant_name: r.variante || null, purchase_price: purchase, sale_price: sale }).select("id").single();
            if (error) throw new Error(error.message);
            variantId = data.id;
            created++;
          }

          if (warehouseId) {
            const { data: invRows } = await supabase.from("inventory").select("*").eq("variant_id", variantId).eq("warehouse_id", warehouseId);
            const inv = invRows?.[0];
            if (inv) {
              await supabase.from("inventory").update({ quantity: inv.quantity + qty, min_stock: minStock }).eq("id", inv.id);
            } else {
              await supabase.from("inventory").insert({ variant_id: variantId, warehouse_id: warehouseId, quantity: qty, min_stock: minStock });
            }
          }
          const imgUrl = r.imagenurl || r.imagen || "";
          if (imgUrl) {
            await supabase.from("product_images").delete().eq("variant_id", variantId);
            await supabase.from("product_images").insert({ variant_id: variantId, url: imgUrl, is_primary: true });
          }
        } catch (rowErr) {
          errors.push(`Fila ${rowNum}: ${rowErr instanceof Error ? rowErr.message : "error"}`);
        }
      }
      setImportSummary(`Importación terminada: ${created} producto(s) nuevo(s), ${updated} actualizado(s).${errors.length ? ` Errores: ${errors.slice(0, 5).join(" · ")}${errors.length > 5 ? ` (+${errors.length - 5} más)` : ""}` : " Sin errores."}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo leer el archivo Excel/CSV.");
    }
  }

  const input = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-green-500";
  const label = "text-xs font-semibold uppercase tracking-wide text-slate-500";

  return (
    <main className="p-6 md:p-8">
      <h1 className="text-3xl font-extrabold text-slate-900">Inventario</h1>
      <p className="mt-1 text-slate-500">Registra tus productos, ponles precio y foto, y controla cuánto tienes guardado en cada almacén.</p>

      {error && <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}
      {scanMsg && <div className="mt-5 flex items-start justify-between gap-3 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-800"><span>📷 {scanMsg}</span><button onClick={() => setScanMsg("")} className="font-bold">✕</button></div>}

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm"><p className="text-sm text-slate-500">Valor inventario</p><p className="mt-1 text-2xl font-bold">${totalValue.toFixed(2)}</p></div>
        <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm"><p className="text-sm text-slate-500">Productos / variantes</p><p className="mt-1 text-2xl font-bold">{rows.length}</p></div>
        <div className="rounded-3xl border border-red-100 bg-red-50/50 p-5 shadow-sm"><p className="text-sm font-semibold text-red-600">Agotados</p><p className="mt-1 text-2xl font-bold text-red-700">{outCount}</p></div>
        <div className="rounded-3xl border border-amber-100 bg-amber-50/50 p-5 shadow-sm"><p className="text-sm font-semibold text-amber-600">Stock bajo</p><p className="mt-1 text-2xl font-bold text-amber-700">{lowCount}</p></div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[380px_1fr]">
        <div className="space-y-6">
          <form onSubmit={handleSubmit} className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">{editingVariantId ? "Editar producto" : "Nuevo producto"}</h2>
            <div className="mt-4 space-y-3">
              <div><label className={label}>Nombre *</label><input required className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej. Agua 600ml" /></div>
              <div><label className={label}>Descripción</label><input className={input} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={label}>Categoría</label>
                  <select className={input} value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                    <option value="">Sin categoría</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select></div>
                <div><label className={label}>Nueva categoría</label><input className={input} value={form.newCategory} onChange={(e) => setForm({ ...form, newCategory: e.target.value })} placeholder="Opcional" /></div>
                <div><label className={label}>Marca</label>
                  <select className={input} value={form.brand_id} onChange={(e) => setForm({ ...form, brand_id: e.target.value })}>
                    <option value="">Sin marca</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select></div>
                <div><label className={label}>Nueva marca</label><input className={input} value={form.newBrand} onChange={(e) => setForm({ ...form, newBrand: e.target.value })} placeholder="Opcional" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={label}>Variante</label><input className={input} value={form.variant_name} onChange={(e) => setForm({ ...form, variant_name: e.target.value })} placeholder="600ml, XL, Rojo…" /></div>
                <div><label className={label}>Código / SKU *</label><input required className={input} value={form.sku_variant} onChange={(e) => setForm({ ...form, sku_variant: e.target.value })} placeholder="SKU-1001" /></div>
                <div><label className={label}>Precio compra</label><input type="number" min="0" step="0.01" className={input} value={form.purchase_price} onChange={(e) => setForm({ ...form, purchase_price: e.target.value })} /></div>
                <div><label className={label}>Precio venta</label><input type="number" min="0" step="0.01" className={input} value={form.sale_price} onChange={(e) => setForm({ ...form, sale_price: e.target.value })} /></div>
                <div><label className={label}>IVA %</label><input type="number" min="0" step="0.01" className={input} value={form.tax_rate} onChange={(e) => setForm({ ...form, tax_rate: e.target.value })} /></div>
                <div><label className={label}>Almacén</label>
                  <select className={input} value={form.warehouse_id} onChange={(e) => setForm({ ...form, warehouse_id: e.target.value })}>
                    <option value="">Sin almacén</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select></div>
                <div><label className={label}>Cantidad en este almacén</label><input type="number" min="0" className={input} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></div>
                <div><label className={label}>Stock mínimo</label><input type="number" min="0" className={input} value={form.min_stock} onChange={(e) => setForm({ ...form, min_stock: e.target.value })} /></div>
              </div>
              <div><label className={label}>URL de imagen (opcional)</label><input className={input} value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="https://…" />
                <input type="file" accept="image/*" className="mt-2 text-xs text-slate-500" onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setError("");
                  const path = `${Date.now()}-${file.name.replace(/\s+/g, "-")}`;
                  const { error: ue } = await supabase.storage.from("productos").upload(path, file, { upsert: true });
                  if (ue) { setError(`No se pudo subir la foto (${ue.message}). Crea el bucket público "productos" en Supabase → Storage, o pega una URL de imagen.`); return; }
                  setForm((f) => ({ ...f, image_url: supabase.storage.from("productos").getPublicUrl(path).data.publicUrl }));
                }} />
                <p className="mt-1 text-[11px] text-slate-400">O sube un archivo al bucket «productos».</p></div>
            </div>
            <div className="mt-5 flex gap-2">
              <button disabled={saving || !can("inventario", editingVariantId ? "editar" : "crear")} className="btn3d flex-1 rounded-xl bg-green-600 px-4 py-2.5 font-semibold text-white hover:bg-green-700 disabled:opacity-50">{!can("inventario", editingVariantId ? "editar" : "crear") ? "🔒 Sin permiso para guardar" : saving ? "Guardando…" : editingVariantId ? "Guardar cambios" : "Crear producto"}</button>
              {editingVariantId && <button type="button" onClick={() => { setEditingVariantId(null); setForm(emptyForm); }} className="rounded-xl border border-slate-200 px-4 py-2.5 font-semibold text-slate-600">Cancelar</button>}
            </div>
          </form>

          <form onSubmit={createWarehouse} className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
            <h2 className="font-bold text-slate-900">Almacenes</h2>
            <p className="mt-1 text-sm text-slate-500">{warehouses.length ? warehouses.map((w) => w.name).join(" · ") : "Aún no hay almacenes. Crea el primero:"}</p>
            <div className="mt-3 flex gap-2">
              <input className={input} value={warehouseName} onChange={(e) => setWarehouseName(e.target.value)} />
              <button className="shrink-0 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Crear</button>
            </div>
          </form>

          <section className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
            <h2 className="font-bold text-slate-900">📥 Importar productos (Excel)</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              Columnas de la plantilla: <b>nombre, sku, variante, precio_compra, precio_venta, stock, stock_minimo, categoria, marca, almacen, descripcion, imagen_url, iva</b>.
              Si el SKU ya existe, se actualizan precios y se suma el stock.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={downloadTemplate} className="rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white">⬇ Descargar plantilla .xlsx</button>
              <label className="cursor-pointer rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">
                Subir Excel/CSV
                <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ""; }} />
              </label>
            </div>
            {importSummary && <p className="mt-3 rounded-2xl bg-green-50 p-3 text-sm font-medium text-green-800">{importSummary}</p>}
          </section>
        </div>

        <section className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-3 md:flex-row">
            <input className={input} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nombre o código…" />
            <button type="button" onClick={() => setShowScanner(true)} className="shrink-0 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">📷 Escanear</button>
            <select className={`${input} md:w-48`} value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
              <option value="">Todas las categorías</option>{categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
            <select className={`${input} md:w-44`} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="todos">Todos</option><option value="disponible">Disponible</option><option value="bajo">Stock bajo</option><option value="agotado">Agotado</option>
            </select>
          </div>

          {loading ? <p className="mt-8 text-slate-500">Cargando inventario…</p> : filtered.length === 0 ? (
            <p className="mt-8 rounded-2xl bg-slate-50 p-6 text-center text-slate-500">No hay productos que coincidan. Crea el primero con el formulario.</p>
          ) : (
            <div className="mt-5 space-y-3">
              {filtered.map((row) => (
                <article key={row.variant.id} className="flex flex-col gap-3 rounded-2xl bg-slate-50 p-4 sm:flex-row sm:items-center">
                  {row.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={row.imageUrl} alt={row.product.name} className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-green-100 text-lg font-bold text-green-700">{row.product.name.slice(0, 1).toUpperCase()}</div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-slate-900">{row.product.name} <span className="font-medium text-slate-500">{row.variant.variant_name ?? ""}</span></p>
                    <p className="text-sm text-slate-500">{row.categoryName} · {row.brandName} · SKU {row.variant.sku_variant}</p>
                    <p className="text-sm font-semibold text-slate-800">${Number(row.variant.sale_price).toFixed(2)} <span className="font-normal text-slate-400">(compra ${Number(row.variant.purchase_price).toFixed(2)})</span></p>
                  </div>
                  <div className="flex items-center gap-2">
                    {can("inventario", "editar") && <button onClick={() => adjustStock(row, -1)} className="btn3d h-9 w-9 rounded-lg bg-white font-bold shadow-sm">−</button>}
                    <span className="min-w-16 text-center text-sm font-bold">Stock: {row.stock}</span>
                    {can("inventario", "editar") && <button onClick={() => adjustStock(row, 1)} className="btn3d h-9 w-9 rounded-lg bg-green-600 font-bold text-white shadow-sm">+</button>}
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${row.stock === 0 ? "bg-red-100 text-red-600" : row.stock <= row.minStock ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700"}`}>
                    {row.stock === 0 ? "Agotado" : row.stock <= row.minStock ? "Stock bajo" : "Disponible"}
                  </span>
                  <div className="flex gap-2">
                    {can("inventario", "editar") && <button onClick={() => startEdit(row)} className="btn3d rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white">Editar</button>}
                    {can("inventario", "eliminar") && <button onClick={() => handleDelete(row)} className="btn3d rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white">Eliminar</button>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <BarcodeScanner
        open={showScanner}
        onClose={() => setShowScanner(false)}
        onDecode={handleScanCode}
      />
    </main>
  );
}
