type ModulePageProps = {
  title: string;
  description: string;
  items: string[];
};

export default function ModulePage({ title, description, items }: ModulePageProps) {
  return (
    <main className="p-6 md:p-8">
      <h1 className="text-3xl font-extrabold text-slate-900">{title}</h1>
      <p className="mt-1 text-slate-500">{description}</p>

      <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <section key={item} className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
            <h2 className="font-bold text-slate-800">{item}</h2>
            <p className="mt-2 text-sm text-slate-500">
              Módulo creado. Aquí se conectará la tabla correspondiente de Supabase en el siguiente paso.
            </p>
          </section>
        ))}
      </div>

      <div className="mt-8 rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">
        Sin datos todavía. Cuando conectemos este módulo a Supabase, aquí aparecerán los registros reales.
      </div>
    </main>
  );
}
