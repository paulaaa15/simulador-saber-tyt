import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Award, BookOpenCheck, ChartLine, Target } from "lucide-react";
import { lazy, Suspense } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import type { Pagina, Resultado } from "../../api/tipos";
import { useAuth } from "../../auth/AuthContext";
import { Boton, Cargando, EstadoAprobado, Indicador, Tarjeta, Vacio } from "../../components/ui";
import { fmtFecha, fmtNota, saludo } from "../../lib/formato";
import { TarjetaSimulacro, useIniciar, useSimulacrosEstudiante } from "./Simulacros";

const Escena3D = lazy(() => import("../../components/Escena3D"));

export function useMisResultados() {
  return useQuery({
    queryKey: ["mis-resultados"],
    queryFn: async () => (await api.get<Pagina<Resultado>>("/intentos/", { params: { tamano: 200 } })).data.results,
  });
}

export default function InicioEstudiante() {
  const { usuario } = useAuth();
  const sims = useSimulacrosEstudiante();
  const res = useMisResultados();
  const { iniciar, modal } = useIniciar();
  const finalizados = (res.data ?? []).filter((r) => r.nota_sobre_5 !== null);
  const notas = finalizados.map((r) => Number(r.nota_sobre_5));
  const promedio = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null;
  const mejor = notas.length ? Math.max(...notas) : null;
  const aprobados = finalizados.filter((r) => r.aprobado).length;
  const enCurso = sims.data?.find((s) => s.intento_en_curso);

  return (
    <>
      <section className="relative mb-8 overflow-hidden rounded-3xl bg-tinta text-arena shadow-[var(--shadow-capa-alta)]">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_85%_30%,rgba(44,122,123,.45),transparent_55%)]" />
        <Suspense fallback={null}>
          <Escena3D compacto className="absolute inset-y-0 right-0 hidden w-[52%] md:block" />
        </Suspense>
        <div className="relative max-w-xl p-7 md:p-10">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#9fd0cf]">{saludo()}</p>
          <h1 className="mt-2 text-[34px] font-semibold leading-tight md:text-[40px]">{usuario?.nombre.split(" ")[0]}, ¿listo para practicar?</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-arena/70">
            Cada simulacro le muestra en qué eje temático está más fuerte y dónde conviene reforzar antes de la prueba.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {enCurso ? (
              <Boton variante="primario" tamano="lg" onClick={() => iniciar(enCurso)}>Continuar «{enCurso.nombre}» <ArrowRight className="size-4" /></Boton>
            ) : (
              <Link to="/simulacros"><Boton variante="primario" tamano="lg">Presentar un simulacro <ArrowRight className="size-4" /></Boton></Link>
            )}
            <Link to="/historial"><Boton variante="fantasma" tamano="lg" className="text-arena hover:bg-white/10">Ver mi progreso</Boton></Link>
          </div>
        </div>
      </section>

      <div className="mb-9 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Indicador etiqueta="Simulacros abiertos" valor={sims.data?.length ?? "—"} icono={<BookOpenCheck className="size-4" />} />
        <Indicador etiqueta="Intentos presentados" valor={finalizados.length} icono={<Target className="size-4" />} detalle={`${aprobados} aprobados`} />
        <Indicador etiqueta="Promedio (0–5)" valor={fmtNota(promedio)} tono="petroleo" icono={<ChartLine className="size-4" />} />
        <Indicador etiqueta="Mejor nota" valor={fmtNota(mejor)} tono="ambar" icono={<Award className="size-4" />} />
      </div>

      <div className="grid gap-8 xl:grid-cols-[1.6fr_1fr]">
        <section>
          <div className="mb-4 flex items-end justify-between">
            <h2 className="text-2xl font-semibold text-tinta">Simulacros disponibles</h2>
            <Link to="/simulacros" className="text-sm font-semibold text-petroleo hover:underline">Ver todos</Link>
          </div>
          {sims.isLoading ? <Cargando filas={2} /> : !sims.data?.length ? (
            <Vacio titulo="No hay simulacros abiertos" texto="Vuelva más tarde." />
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {sims.data.slice(0, 4).map((s) => <TarjetaSimulacro key={s.id_cuestionario} s={s} onIniciar={iniciar} />)}
            </div>
          )}
        </section>
        <section>
          <h2 className="mb-4 text-2xl font-semibold text-tinta">Últimos resultados</h2>
          <Tarjeta className="divide-y divide-borde/70">
            {res.isLoading ? <div className="p-5"><Cargando filas={3} /></div> : !finalizados.length ? (
              <p className="p-6 text-sm text-suave">Aún no ha presentado simulacros.</p>
            ) : finalizados.slice(0, 6).map((r) => (
              <Link key={r.id_intento} to={`/resultados/${r.id_intento}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-arena/40">
                <div className="cifra grid size-12 shrink-0 place-items-center rounded-xl bg-arena text-[15px] font-semibold text-tinta">{fmtNota(r.nota_sobre_5)}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-tinta">{r.cuestionario}</p>
                  <p className="text-xs text-suave">{fmtFecha(r.fecha_fin)} · intento {r.numero_intento}</p>
                </div>
                <EstadoAprobado aprobado={r.aprobado} />
              </Link>
            ))}
          </Tarjeta>
        </section>
      </div>
      {modal}
    </>
  );
}
