import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Award, ChartColumn, CircleCheck, Users } from "lucide-react";
import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../../api/client";
import type { Consolidado, Pagina, Simulacro } from "../../api/tipos";
import { useAuth } from "../../auth/AuthContext";
import { Boton, Cargando, Indicador, Insignia, Tarjeta } from "../../components/ui";
import { ESTADO_SIMULACRO, fmtNota, fmtPct, saludo } from "../../lib/formato";

const Escena3D = lazy(() => import("../../components/Escena3D"));

export default function Panel() {
  const { usuario, puede } = useAuth();
  const verReportes = puede("reportes", "ver");
  const cons = useQuery({ queryKey: ["reportes", "panel"], enabled: verReportes, queryFn: async () => (await api.get<Consolidado>("/reportes/", { params: { tamano: 1 } })).data });
  const periodos = useQuery({ queryKey: ["reportes", "por-periodo"], enabled: verReportes, queryFn: async () => (await api.get<Record<string, number | string>[]>("/reportes/por-periodo/")).data });
  const ejes = useQuery({ queryKey: ["reportes", "por-eje"], enabled: verReportes, queryFn: async () => (await api.get<Record<string, number | string>[]>("/reportes/por-eje/")).data });
  const dificiles = useQuery({ queryKey: ["reportes", "dificiles"], enabled: verReportes, queryFn: async () => (await api.get<Record<string, string | number>[]>("/reportes/preguntas-dificiles/")).data });
  const sims = useQuery({ queryKey: ["simulacros", "panel"], queryFn: async () => (await api.get<Pagina<Simulacro>>("/simulacros/", { params: { tamano: 6 } })).data.results });
  const ind = cons.data?.indicadores;

  return (
    <>
      <section className="relative mb-8 overflow-hidden rounded-3xl bg-tinta text-arena shadow-[var(--shadow-capa-alta)]">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_85%_30%,rgba(44,122,123,.45),transparent_55%)]" />
        <Suspense fallback={null}><Escena3D compacto className="absolute inset-y-0 right-0 hidden w-1/2 md:block" /></Suspense>
        <div className="relative max-w-xl p-7 md:p-10">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#9fd0cf]">{saludo()} · {usuario?.rol}</p>
          <h1 className="mt-2 text-[34px] font-semibold leading-tight md:text-[40px]">{usuario?.nombre}</h1>
          <p className="mt-3 text-[15px] text-arena/70">Resumen del desempeño de los estudiantes en los simulacros {usuario?.rol === "Docente" ? "a su cargo" : "del sistema"}.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/simulacros"><Boton tamano="lg">Gestionar simulacros <ArrowRight className="size-4" /></Boton></Link>
            {verReportes && <Link to="/reportes"><Boton variante="fantasma" tamano="lg" className="text-arena hover:bg-white/10">Consultas y reportes</Boton></Link>}
          </div>
        </div>
      </section>

      {verReportes && (
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Indicador etiqueta="Estudiantes evaluados" valor={ind?.estudiantes} icono={<Users className="size-4" />} detalle={`${ind?.intentos_finalizados ?? "—"} intentos finalizados`} />
          <Indicador etiqueta="Promedio general" valor={fmtNota(ind?.promedio)} tono="petroleo" icono={<ChartColumn className="size-4" />} detalle={`Mín. ${fmtNota(ind?.nota_minima)} · Máx. ${fmtNota(ind?.nota_maxima)}`} />
          <Indicador etiqueta="Aprobación" valor={fmtPct(ind?.porcentaje_aprobacion)} tono="ambar" icono={<CircleCheck className="size-4" />} detalle={`${ind?.aprobados ?? "—"} aprobados · ${ind?.no_aprobados ?? "—"} no`} />
          <Indicador etiqueta="Aciertos" valor={fmtPct(ind?.porcentaje_aciertos)} icono={<Award className="size-4" />} detalle={`${ind?.respuestas_registradas ?? "—"} respuestas registradas`} />
        </div>
      )}

      {verReportes && (
        <div className="mb-8 grid gap-6 xl:grid-cols-2">
          <Tarjeta className="p-6">
            <h2 className="text-xl font-semibold text-tinta">Promedio por período</h2>
            <div className="mt-4 h-[250px]">
              {periodos.isLoading ? <Cargando filas={2} /> : (
                <ResponsiveContainer>
                  <BarChart data={periodos.data} margin={{ left: -16 }}>
                    <CartesianGrid stroke="#ece6dc" vertical={false} />
                    <XAxis dataKey="periodo" tick={{ fontSize: 12, fill: "#6b7280" }} />
                    <YAxis domain={[0, 5]} tick={{ fontSize: 12, fill: "#6b7280" }} />
                    <Tooltip cursor={{ fill: "rgba(27,42,65,.04)" }} formatter={(v, n) => [n === "promedio" ? fmtNota(v as number) : v, n === "promedio" ? "Promedio (0–5)" : n]} />
                    <ReferenceLine y={3} stroke="#c98a2b" strokeDasharray="5 5" label={{ value: "Aprobación", position: "insideTopRight", fontSize: 11, fill: "#c98a2b" }} />
                    <Bar dataKey="promedio" fill="#2c7a7b" radius={[8, 8, 0, 0]} barSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Tarjeta>
          <Tarjeta className="p-6">
            <h2 className="text-xl font-semibold text-tinta">Aciertos por eje temático</h2>
            <div className="mt-4 h-[250px]">
              {ejes.isLoading ? <Cargando filas={2} /> : (
                <ResponsiveContainer>
                  <BarChart data={ejes.data} layout="vertical" margin={{ left: 10, right: 20 }}>
                    <CartesianGrid horizontal={false} stroke="#ece6dc" />
                    <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 12, fill: "#6b7280" }} />
                    <YAxis type="category" dataKey="eje" width={160} tick={{ fontSize: 12, fill: "#1f2733" }} />
                    <Tooltip formatter={(v) => [`${v} %`, "Aciertos"]} cursor={{ fill: "rgba(27,42,65,.04)" }} />
                    <Bar dataKey="porcentaje_aciertos" fill="#c98a2b" radius={[0, 8, 8, 0]} barSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Tarjeta>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Tarjeta className="p-6">
          <div className="flex items-end justify-between">
            <h2 className="text-xl font-semibold text-tinta">Simulacros recientes</h2>
            <Link to="/simulacros" className="text-sm font-semibold text-petroleo hover:underline">Ver todos</Link>
          </div>
          <ul className="mt-4 divide-y divide-borde/70">
            {sims.isLoading ? <Cargando filas={3} /> : sims.data?.map((s) => (
              <li key={s.id_cuestionario} className="flex items-center gap-3 py-3">
                <Insignia tono="oscuro" className="cifra">{s.codigo}</Insignia>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-tinta">{s.nombre}</span>
                <span className="cifra hidden text-xs text-suave sm:block">{s.total_preguntas} preg. · {s.total_intentos} intentos</span>
                <Insignia tono={ESTADO_SIMULACRO[s.estado].tono}>{ESTADO_SIMULACRO[s.estado].texto}</Insignia>
              </li>
            ))}
          </ul>
        </Tarjeta>
        {verReportes && (
          <Tarjeta className="p-6">
            <h2 className="text-xl font-semibold text-tinta">Preguntas con más dificultad</h2>
            <p className="text-sm text-suave">Menor porcentaje de acierto (mínimo 3 respuestas).</p>
            <ol className="mt-4 space-y-3">
              {dificiles.data?.slice(0, 5).map((p, i) => (
                <li key={String(p.id_pregunta)} className="flex gap-3">
                  <span className="cifra grid size-7 shrink-0 place-items-center rounded-lg bg-terracota-claro text-xs font-bold text-terracota">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm text-tinta">{p.enunciado}</p>
                    <p className="text-xs text-suave">{p.eje} · <span className="cifra">{fmtPct(Number(p.porcentaje_aciertos))}</span> de acierto en {p.presentadas} respuestas</p>
                  </div>
                </li>
              ))}
            </ol>
          </Tarjeta>
        )}
      </div>
    </>
  );
}
