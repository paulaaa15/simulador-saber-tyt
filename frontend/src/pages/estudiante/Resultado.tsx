import { useQuery } from "@tanstack/react-query";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { ArrowLeft, Check, CircleMinus, Clock, X } from "lucide-react";
import { useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, mensajeError } from "../../api/client";
import type { IntentoDetalle } from "../../api/tipos";
import { useAuth } from "../../auth/AuthContext";
import { Boton, Cargando, cn, Encabezado, ErrorCaja, EstadoAprobado, Insignia, Tarjeta } from "../../components/ui";
import { fmtFechaHora, fmtNota } from "../../lib/formato";

function NotaAnimada({ valor }: { valor: number }) {
  const mv = useMotionValue(0);
  const texto = useTransform(mv, (v) => v.toLocaleString("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  useEffect(() => {
    const c = animate(mv, valor, { duration: 1.1, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [valor, mv]);
  return <motion.span>{texto}</motion.span>;
}

function Anillo({ nota, aprobado }: { nota: number; aprobado: boolean | null }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-[180px]">
      <svg viewBox="0 0 170 170" className="size-full -rotate-90">
        <circle cx="85" cy="85" r={r} fill="none" stroke="#ece6dc" strokeWidth="12" />
        <motion.circle cx="85" cy="85" r={r} fill="none" stroke={aprobado ? "#2c7a7b" : "#b4533c"} strokeWidth="12" strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - nota / 5) }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="cifra text-[44px] font-semibold leading-none text-tinta"><NotaAnimada valor={nota} /></p>
          <p className="mt-1 text-xs text-suave">sobre 5,00</p>
        </div>
      </div>
    </div>
  );
}

export default function ResultadoDetalle() {
  const { id } = useParams();
  const navegar = useNavigate();
  const { usuario } = useAuth();
  const q = useQuery({ queryKey: ["resultado", id], queryFn: async () => (await api.get<IntentoDetalle>(`/resultados/${id}/`)).data });

  if (q.isLoading) return <Cargando filas={4} />;
  if (q.isError) return <ErrorCaja mensaje={mensajeError(q.error)} />;
  const d = q.data!;
  const nota = Number(d.nota_sobre_5 ?? 0);
  const revision = d.cuestionario.permitir_revision;
  const esPropio = usuario?.nombre === d.estudiante;

  return (
    <>
      <button onClick={() => navegar(-1)} className="mb-4 flex items-center gap-1.5 text-sm font-semibold text-suave hover:text-tinta cursor-pointer">
        <ArrowLeft className="size-4" /> Volver
      </button>
      <Encabezado eyebrow={`${d.cuestionario.codigo} · intento ${d.numero_intento}`} titulo={d.cuestionario.nombre}
        subtitulo={<>{esPropio ? "Su resultado" : d.estudiante}{d.curso ? ` · ${d.curso}` : ""} · finalizado el {fmtFechaHora(d.fecha_fin)}</>} />

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <Tarjeta className="flex flex-col items-center p-7 text-center">
          <Anillo nota={nota} aprobado={d.aprobado} />
          <div className="mt-4"><EstadoAprobado aprobado={d.aprobado} /></div>
          {d.estado === "CERRADO_POR_TIEMPO" && <p className="mt-3 flex items-center gap-1.5 text-xs text-ambar"><Clock className="size-3.5" /> Cerrado automáticamente por tiempo</p>}
          <dl className="mt-6 grid w-full grid-cols-3 gap-2">
            {[
              { e: "Aciertos", v: d.resumen.aciertos ?? 0, c: "text-petroleo" },
              { e: "Errores", v: d.resumen.errores ?? 0, c: "text-terracota" },
              { e: "Sin responder", v: d.resumen.sin_responder, c: "text-suave" },
            ].map((x) => (
              <div key={x.e} className="rounded-xl bg-arena/70 py-3">
                <dd className={cn("cifra text-2xl font-semibold", x.c)}>{x.v}</dd>
                <dt className="text-[11px] text-suave">{x.e}</dt>
              </div>
            ))}
          </dl>
          <p className="mt-5 text-xs leading-relaxed text-suave">
            Calificación: <span className="cifra">{fmtNota(d.puntaje_obtenido)}</span> ÷ <span className="cifra">{fmtNota(d.puntaje_total_posible)}</span> puntos × {fmtNota(d.cuestionario.calificacion_maxima)} =
            {" "}<b className="cifra text-tinta">{fmtNota(d.calificacion)}</b>. Aprueba con <span className="cifra">{fmtNota(d.cuestionario.calificacion_aprobacion)}</span>.
          </p>
          {esPropio && <Link to="/simulacros" className="mt-5 w-full"><Boton variante="oscuro" className="w-full">Presentar otro simulacro</Boton></Link>}
        </Tarjeta>

        <Tarjeta className="p-6">
          <h2 className="text-xl font-semibold text-tinta">Desempeño por eje temático</h2>
          <p className="text-sm text-suave">Porcentaje de aciertos en cada eje de este intento.</p>
          <div className="mt-4 h-[280px]">
            <ResponsiveContainer>
              <BarChart data={d.por_eje} layout="vertical" margin={{ left: 10, right: 30 }}>
                <CartesianGrid horizontal={false} stroke="#ece6dc" />
                <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 12, fill: "#6b7280" }} />
                <YAxis type="category" dataKey="eje" width={170} tick={{ fontSize: 12, fill: "#1f2733" }} />
                <Tooltip formatter={(v) => [`${v} %`, "Aciertos"]} cursor={{ fill: "rgba(27,42,65,.04)" }} />
                <Bar dataKey="porcentaje" radius={[0, 8, 8, 0]} barSize={22}>
                  {d.por_eje.map((e) => <Cell key={e.eje} fill={e.porcentaje >= 60 ? "#2c7a7b" : e.porcentaje >= 40 ? "#c98a2b" : "#b4533c"} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {d.por_eje.map((e) => <Insignia key={e.eje}>{e.eje}: <span className="cifra">{e.aciertos}/{e.preguntas}</span></Insignia>)}
          </div>
        </Tarjeta>
      </div>

      <section className="mt-10">
        <h2 className="mb-4 text-2xl font-semibold text-tinta">Revisión de respuestas</h2>
        {!revision ? (
          <Tarjeta className="p-6 text-sm text-suave">El docente desactivó la revisión de respuestas para este simulacro.</Tarjeta>
        ) : (
          <div className="space-y-4">
            {d.preguntas.map((p) => (
              <Tarjeta key={p.id_pregunta} className="p-5 md:p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn("grid size-7 place-items-center rounded-lg text-white", p.es_correcta ? "bg-petroleo" : p.es_correcta === false ? "bg-terracota" : "bg-suave")}>
                    {p.es_correcta ? <Check className="size-4" /> : p.es_correcta === false ? <X className="size-4" /> : <CircleMinus className="size-4" />}
                  </span>
                  <span className="cifra text-sm font-semibold text-suave">Pregunta {p.numero}</span>
                  <Insignia>{p.categoria}</Insignia>
                  {p.es_correcta == null && <Insignia tono="alerta">Sin responder</Insignia>}
                </div>
                {p.texto_base && <p className="mt-3 rounded-xl bg-arena/60 px-4 py-3 text-sm text-texto">{p.texto_base}</p>}
                <p className="mt-3 text-[17px] font-medium text-tinta">{p.enunciado}</p>
                <div className="mt-3 grid gap-2 md:grid-cols-2">
                  {p.opciones.map((o) => {
                    const correcta = o.id_opcion === p.id_opcion_correcta;
                    const elegida = o.id_opcion === p.id_opcion_seleccionada;
                    return (
                      <div key={o.id_opcion} className={cn("flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm",
                        correcta ? "border-petroleo/40 bg-petroleo-claro/60" : elegida ? "border-terracota/40 bg-terracota-claro/60" : "border-borde")}>
                        <span className="cifra font-bold text-pizarra">{o.letra}</span>
                        <span className="flex-1">{o.texto}</span>
                        {correcta && <Insignia tono="exito">Correcta</Insignia>}
                        {elegida && !correcta && <Insignia tono="error">Su respuesta</Insignia>}
                      </div>
                    );
                  })}
                </div>
                {p.retroalimentacion && <p className="mt-3 text-sm text-suave"><b className="text-pizarra">Retroalimentación:</b> {p.retroalimentacion}</p>}
              </Tarjeta>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
