import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Award, ChartColumn, CircleCheck, Download, Eraser, Target, Users } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { api, descargar, mensajeError } from "../../api/client";
import type { Consolidado, OpcionesFiltros } from "../../api/tipos";
import { useAuth } from "../../auth/AuthContext";
import { Boton, Campo, Cargando, cn, Encabezado, ErrorCaja, EstadoAprobado, Indicador, Pestanas, Paginador, Selector, Tabla, Tarjeta, Vacio } from "../../components/ui";
import { fmtFechaHora, fmtNota, fmtPct } from "../../lib/formato";

type Filtros = { anio: string; periodo: string; curso: string; categoria: string; estudiante: string; cuestionario: string };
const VACIOS: Filtros = { anio: "", periodo: "", curso: "", categoria: "", estudiante: "", cuestionario: "" };
type Vista = "calificaciones" | "periodo" | "curso" | "eje" | "historial" | "dificiles";
type Fila = Record<string, string | number | boolean | null>;

const limpiar = (f: Filtros) => Object.fromEntries(Object.entries(f).filter(([, v]) => v !== ""));

function TablaSimple({ columnas, filas }: { columnas: { k: string; t: string; nota?: boolean; pct?: boolean; num?: boolean }[]; filas: Fila[] }) {
  if (!filas.length) return <Vacio titulo="Sin resultados" texto="No hay registros para los filtros seleccionados." />;
  return (
    <Tabla>
      <thead><tr>{columnas.map((c) => <th key={c.k} className={cn((c.nota || c.pct || c.num) && "text-right")}>{c.t}</th>)}</tr></thead>
      <tbody>
        {filas.map((f, i) => (
          <tr key={i}>
            {columnas.map((c) => (
              <td key={c.k} className={cn((c.nota || c.pct || c.num) && "cifra text-right")}>
                {c.nota ? fmtNota(f[c.k] as number) : c.pct ? fmtPct(f[c.k] as number) : String(f[c.k] ?? "—")}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </Tabla>
  );
}

export default function Reportes() {
  const { puede } = useAuth();
  const [f, setF] = useState<Filtros>(VACIOS);
  const [vista, setVista] = useState<Vista>("calificaciones");
  const [pagina, setPagina] = useState(1);
  const [orden, setOrden] = useState("fecha");
  const [exportando, setExportando] = useState("");
  const params = limpiar(f);

  const opciones = useQuery({ queryKey: ["rep-opciones", f.anio, f.periodo, f.curso], queryFn: async () => (await api.get<OpcionesFiltros>("/reportes/opciones/", { params: { anio: f.anio, periodo: f.periodo, curso: f.curso } })).data, placeholderData: keepPreviousData });
  const cons = useQuery({ queryKey: ["rep-consolidado", params, pagina, orden], queryFn: async () => (await api.get<Consolidado>("/reportes/", { params: { ...params, page: pagina, orden } })).data, placeholderData: keepPreviousData });
  const rutas: Record<Exclude<Vista, "calificaciones">, string> = { periodo: "por-periodo", curso: "por-curso", eje: "por-eje", historial: "historial", dificiles: "preguntas-dificiles" };
  const aux = useQuery({
    queryKey: ["rep", vista, params], enabled: vista !== "calificaciones" && (vista !== "historial" || !!f.estudiante),
    queryFn: async () => (await api.get(`/reportes/${rutas[vista as keyof typeof rutas]}/`, { params })).data,
    placeholderData: keepPreviousData,
  });

  // Filtros en cascada: al cambiar un filtro "padre" se limpian los hijos
  function cambiar(campo: keyof Filtros, valor: string) {
    const nuevo = { ...f, [campo]: valor };
    if (campo === "anio") Object.assign(nuevo, { periodo: "", curso: "", estudiante: "" });
    if (campo === "periodo") Object.assign(nuevo, { curso: "", estudiante: "" });
    if (campo === "curso") Object.assign(nuevo, { estudiante: "" });
    setF(nuevo);
    setPagina(1);
  }

  async function exportar(tipo: "consolidado" | "eje" | "historial") {
    if (tipo === "historial" && !f.estudiante) return toast.error("Seleccione un estudiante para exportar su historial.");
    setExportando(tipo);
    try {
      const nombre = await descargar(`/reportes/${tipo}/excel/`, params);
      toast.success(`Descargado: ${nombre}`);
    } catch (e) {
      toast.error(mensajeError(e));
    } finally {
      setExportando("");
    }
  }

  const ind = cons.data?.indicadores;
  const o = opciones.data;
  const historial = vista === "historial" ? (aux.data as { intentos: Fila[] } | undefined) : undefined;

  return (
    <>
      <Encabezado eyebrow="Consultas y reportes" titulo="Resultados de los simulacros"
        subtitulo="Filtre de lo general a lo particular. Todos los datos salen de la base de datos con los mismos filtros que la exportación a Excel."
        acciones={puede("reportes", "exportar") && <>
          <Boton variante="secundario" icono={<Download className="size-4" />} cargando={exportando === "consolidado"} onClick={() => exportar("consolidado")}>Excel consolidado</Boton>
          <Boton variante="secundario" icono={<Download className="size-4" />} cargando={exportando === "eje"} onClick={() => exportar("eje")}>Excel por eje</Boton>
          <Boton variante="secundario" icono={<Download className="size-4" />} cargando={exportando === "historial"} onClick={() => exportar("historial")}>Excel historial</Boton>
        </>} />

      <Tarjeta className="mb-6 p-5">
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Campo etiqueta="1. Año">
            <Selector value={f.anio} onChange={(e) => cambiar("anio", e.target.value)}>
              <option value="">Todos</option>{o?.anios.map((a) => <option key={a} value={a}>{a}</option>)}
            </Selector>
          </Campo>
          <Campo etiqueta="2. Período">
            <Selector value={f.periodo} onChange={(e) => cambiar("periodo", e.target.value)}>
              <option value="">Todos</option>{o?.periodos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </Selector>
          </Campo>
          <Campo etiqueta="3. Curso">
            <Selector value={f.curso} onChange={(e) => cambiar("curso", e.target.value)}>
              <option value="">Todos</option>{o?.cursos.map((c) => <option key={c.id} value={c.id}>{c.nombre} · {c.periodo}</option>)}
            </Selector>
          </Campo>
          <Campo etiqueta="4. Eje temático">
            <Selector value={f.categoria} onChange={(e) => cambiar("categoria", e.target.value)}>
              <option value="">Todos</option>{o?.ejes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </Selector>
          </Campo>
          <Campo etiqueta="5. Estudiante">
            <Selector value={f.estudiante} onChange={(e) => cambiar("estudiante", e.target.value)}>
              <option value="">Todos</option>{o?.estudiantes.map((u) => <option key={u.id} value={u.id}>{u.nombre}{u.codigo ? ` · ${u.codigo}` : ""}</option>)}
            </Selector>
          </Campo>
          <Campo etiqueta="Simulacro">
            <Selector value={f.cuestionario} onChange={(e) => cambiar("cuestionario", e.target.value)}>
              <option value="">Todos</option>{o?.simulacros.map((s) => <option key={s.id} value={s.id}>{s.codigo}</option>)}
            </Selector>
          </Campo>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-borde pt-4 text-xs text-suave">
          <span>Regla de aprobación: nota ≥ 3,00 sobre 5,00 (o la definida en cada simulacro). Notas expresadas de 0,00 a 5,00.</span>
          <Boton variante="fantasma" tamano="sm" icono={<Eraser className="size-4" />} onClick={() => { setF(VACIOS); setPagina(1); }}>Limpiar filtros</Boton>
        </div>
      </Tarjeta>

      {cons.isError ? <ErrorCaja mensaje={mensajeError(cons.error)} /> : (
        <div className={cn("mb-7 grid grid-cols-2 gap-4 lg:grid-cols-4 transition-opacity", cons.isFetching && "opacity-60")}>
          <Indicador etiqueta="Estudiantes / intentos" valor={ind ? `${ind.estudiantes} / ${ind.intentos_finalizados}` : "—"} icono={<Users className="size-4" />} detalle={ind?.intentos_en_curso ? `${ind.intentos_en_curso} en curso (no cuentan)` : "Intentos finalizados"} />
          <Indicador etiqueta="Promedio" valor={fmtNota(ind?.promedio)} tono="petroleo" icono={<ChartColumn className="size-4" />} detalle={`Mín. ${fmtNota(ind?.nota_minima)} · Máx. ${fmtNota(ind?.nota_maxima)}`} />
          <Indicador etiqueta="% de aprobación" valor={fmtPct(ind?.porcentaje_aprobacion)} tono="ambar" icono={<CircleCheck className="size-4" />} detalle={`${ind?.aprobados ?? 0} aprobados · ${ind?.no_aprobados ?? 0} no aprobados`} />
          <Indicador etiqueta="% de aciertos" valor={fmtPct(ind?.porcentaje_aciertos)} icono={<Target className="size-4" />} detalle={`${ind?.aciertos ?? 0} de ${ind?.preguntas_presentadas ?? 0} preguntas`} />
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Pestanas<Vista> valor={vista} onCambiar={setVista} opciones={[
          { valor: "calificaciones", etiqueta: "Calificaciones" }, { valor: "periodo", etiqueta: "Por período" }, { valor: "curso", etiqueta: "Por curso" },
          { valor: "eje", etiqueta: "Por eje" }, { valor: "historial", etiqueta: "Historial individual" }, { valor: "dificiles", etiqueta: "Preguntas difíciles" },
        ]} />
        {vista === "calificaciones" && (
          <Selector value={orden} onChange={(e) => { setOrden(e.target.value); setPagina(1); }} className="w-56">
            <option value="fecha">Más recientes primero</option><option value="nota">Nota: mayor a menor</option>
            <option value="nota_asc">Nota: menor a mayor</option><option value="estudiante">Estudiante (A–Z)</option>
          </Selector>
        )}
      </div>

      {vista === "calificaciones" && (cons.isLoading ? <Cargando /> : !cons.data?.resultados.length ? (
        <Vacio titulo="Sin resultados" texto="No hay intentos para los filtros seleccionados. Pruebe con «Limpiar filtros»." />
      ) : (
        <>
          <Tabla className={cn(cons.isFetching && "opacity-60")}>
            <thead><tr><th>Estudiante</th><th>Curso</th><th>Simulacro</th><th>Fecha</th><th className="text-right">Nota</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {cons.data.resultados.map((r) => (
                <tr key={r.id_intento}>
                  <td><p className="font-semibold text-tinta">{r.estudiante}</p>{r.codigo_estudiante && <p className="cifra text-xs text-suave">{r.codigo_estudiante}</p>}</td>
                  <td>{r.curso}<p className="text-xs text-suave">{r.periodo}</p></td>
                  <td><p>{r.simulacro}</p><p className="text-xs text-suave">{r.codigo_simulacro} · intento {r.numero_intento}</p></td>
                  <td className="whitespace-nowrap text-suave">{fmtFechaHora(r.fecha)}</td>
                  <td className="cifra text-right text-[15px] font-semibold">{fmtNota(r.nota)}</td>
                  <td>{r.estado === "En curso" ? <span className="text-xs text-suave">En curso</span> : <EstadoAprobado aprobado={r.aprobado} />}</td>
                  <td>{r.estado !== "En curso" && <Link to={`/resultados/${r.id_intento}`} className="text-sm font-semibold text-petroleo hover:underline">Detalle</Link>}</td>
                </tr>
              ))}
            </tbody>
          </Tabla>
          <Paginador pagina={cons.data.pagina} paginas={cons.data.paginas} total={cons.data.total} onCambiar={setPagina} />
        </>
      ))}

      {vista !== "calificaciones" && aux.isError && <ErrorCaja mensaje={mensajeError(aux.error)} />}

      {vista === "periodo" && aux.data && (
        <div className="grid gap-6 xl:grid-cols-[1fr_1.2fr]">
          <Tarjeta className="p-5"><div className="h-[280px]"><ResponsiveContainer>
            <BarChart data={aux.data as Fila[]} margin={{ left: -16 }}>
              <CartesianGrid stroke="#ece6dc" vertical={false} /><XAxis dataKey="periodo" tick={{ fontSize: 12 }} /><YAxis domain={[0, 5]} tick={{ fontSize: 12 }} />
              <Tooltip /><ReferenceLine y={3} stroke="#c98a2b" strokeDasharray="5 5" />
              <Bar dataKey="promedio" name="Promedio" fill="#1b2a41" radius={[8, 8, 0, 0]} barSize={40} />
            </BarChart></ResponsiveContainer></div></Tarjeta>
          <TablaSimple filas={aux.data as Fila[]} columnas={[{ k: "periodo", t: "Período" }, { k: "simulacros", t: "Simulacros", num: true }, { k: "estudiantes", t: "Estudiantes", num: true }, { k: "intentos", t: "Intentos", num: true }, { k: "promedio", t: "Promedio", nota: true }, { k: "porcentaje_aprobacion", t: "% aprob.", pct: true }]} />
        </div>
      )}
      {vista === "curso" && aux.data && (
        <TablaSimple filas={aux.data as Fila[]} columnas={[{ k: "nombre_curso", t: "Curso" }, { k: "periodo", t: "Período" }, { k: "estudiantes", t: "Estudiantes", num: true }, { k: "intentos", t: "Intentos", num: true }, { k: "promedio", t: "Promedio", nota: true }, { k: "minima", t: "Mínima", nota: true }, { k: "maxima", t: "Máxima", nota: true }, { k: "porcentaje_aprobacion", t: "% aprob.", pct: true }]} />
      )}
      {vista === "eje" && aux.data && (
        <div className="grid gap-6 xl:grid-cols-[1fr_1.3fr]">
          <Tarjeta className="p-5"><div className="h-[300px]"><ResponsiveContainer>
            <BarChart data={aux.data as Fila[]} layout="vertical" margin={{ left: 10, right: 20 }}>
              <CartesianGrid horizontal={false} stroke="#ece6dc" /><XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 12 }} />
              <YAxis type="category" dataKey="eje" width={150} tick={{ fontSize: 12 }} /><Tooltip formatter={(v) => [`${v} %`, "Aciertos"]} />
              <Bar dataKey="porcentaje_aciertos" fill="#2c7a7b" radius={[0, 8, 8, 0]} barSize={22} />
            </BarChart></ResponsiveContainer></div></Tarjeta>
          <TablaSimple filas={aux.data as Fila[]} columnas={[{ k: "eje", t: "Eje" }, { k: "presentadas", t: "Preguntas", num: true }, { k: "aciertos", t: "Aciertos", num: true }, { k: "errores", t: "Errores", num: true }, { k: "sin_responder", t: "Sin resp.", num: true }, { k: "porcentaje_aciertos", t: "% aciertos", pct: true }, { k: "nota_equivalente", t: "Equiv. /5", nota: true }]} />
        </div>
      )}
      {vista === "historial" && (!f.estudiante ? (
        <Vacio icono={<Award />} titulo="Seleccione un estudiante" texto="Use el filtro 5 (Estudiante) para ver sus intentos en orden cronológico y su evolución." />
      ) : historial && (
        <div className="grid gap-6">
          <Tarjeta className="p-5"><div className="h-[260px]"><ResponsiveContainer>
            <LineChart data={historial.intentos.map((x) => ({ ...x, fechaCorta: fmtFechaHora(String(x.fecha)) }))} margin={{ left: -16, right: 16 }}>
              <CartesianGrid stroke="#ece6dc" vertical={false} /><XAxis dataKey="fechaCorta" tick={{ fontSize: 11 }} /><YAxis domain={[0, 5]} tick={{ fontSize: 12 }} />
              <Tooltip /><ReferenceLine y={3} stroke="#c98a2b" strokeDasharray="5 5" />
              <Line dataKey="nota" stroke="#2c7a7b" strokeWidth={3} dot={{ r: 5, fill: "#fff", strokeWidth: 2.5 }} />
            </LineChart></ResponsiveContainer></div></Tarjeta>
          <TablaSimple filas={historial.intentos.map((x) => ({ ...x, fecha: fmtFechaHora(String(x.fecha)), variacion: x.variacion == null ? "—" : `${Number(x.variacion) > 0 ? "+" : ""}${fmtNota(x.variacion as number)}` }))}
            columnas={[{ k: "fecha", t: "Fecha" }, { k: "periodo", t: "Período" }, { k: "curso", t: "Curso" }, { k: "simulacro", t: "Simulacro" }, { k: "respondidas", t: "Resp.", num: true }, { k: "aciertos", t: "Aciertos", num: true }, { k: "errores", t: "Errores", num: true }, { k: "nota", t: "Nota", nota: true }, { k: "variacion", t: "Variación", num: true }, { k: "estado", t: "Estado" }]} />
        </div>
      ))}
      {vista === "dificiles" && aux.data && (
        <TablaSimple filas={aux.data as Fila[]} columnas={[{ k: "enunciado", t: "Pregunta" }, { k: "eje", t: "Eje" }, { k: "presentadas", t: "Respuestas", num: true }, { k: "errores", t: "Errores", num: true }, { k: "porcentaje_aciertos", t: "% acierto", pct: true }]} />
      )}
      {vista !== "calificaciones" && aux.isLoading && <Cargando />}
    </>
  );
}
