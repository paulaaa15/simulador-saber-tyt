import { History } from "lucide-react";
import { Link } from "react-router-dom";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { mensajeError } from "../../api/client";
import { Cargando, Encabezado, ErrorCaja, EstadoAprobado, Insignia, Tabla, Tarjeta, Vacio } from "../../components/ui";
import { fmtFecha, fmtFechaHora, fmtNota } from "../../lib/formato";
import { useMisResultados } from "./Inicio";

export default function Historial() {
  const q = useMisResultados();
  if (q.isLoading) return <Cargando filas={4} />;
  if (q.isError) return <ErrorCaja mensaje={mensajeError(q.error)} reintentar={() => q.refetch()} />;
  const lista = (q.data ?? []).filter((r) => r.nota_sobre_5 !== null);
  const cronologico = [...lista].reverse().map((r, i) => ({ n: i + 1, nota: Number(r.nota_sobre_5), fecha: fmtFecha(r.fecha_fin), simulacro: r.cuestionario }));

  return (
    <>
      <Encabezado eyebrow="Mis resultados" titulo="Mi progreso" subtitulo="Todos sus intentos finalizados, en orden cronológico. La línea punteada marca la nota de aprobación (3,00)." />
      {!lista.length ? (
        <Vacio icono={<History />} titulo="Todavía no hay resultados" texto="Presente su primer simulacro para ver aquí su evolución." />
      ) : (
        <>
          <Tarjeta className="mb-8 p-6">
            <h2 className="text-xl font-semibold text-tinta">Evolución de la nota</h2>
            <div className="mt-4 h-[260px]">
              <ResponsiveContainer>
                <LineChart data={cronologico} margin={{ left: -10, right: 16, top: 10 }}>
                  <CartesianGrid stroke="#ece6dc" vertical={false} />
                  <XAxis dataKey="fecha" tick={{ fontSize: 12, fill: "#6b7280" }} />
                  <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={{ fontSize: 12, fill: "#6b7280" }} />
                  <ReferenceLine y={3} stroke="#c98a2b" strokeDasharray="5 5" />
                  <Tooltip formatter={(v) => [fmtNota(v as number), "Nota"]} labelFormatter={(_, p) => p?.[0]?.payload?.simulacro ?? ""} />
                  <Line type="monotone" dataKey="nota" stroke="#2c7a7b" strokeWidth={3} dot={{ r: 5, fill: "#fff", strokeWidth: 2.5 }} activeDot={{ r: 7 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Tarjeta>
          <Tabla>
            <thead>
              <tr><th>Fecha</th><th>Simulacro</th><th>Curso</th><th>Intento</th><th className="text-right">Nota</th><th>Estado</th><th></th></tr>
            </thead>
            <tbody>
              {lista.map((r) => (
                <tr key={r.id_intento}>
                  <td className="whitespace-nowrap text-suave">{fmtFechaHora(r.fecha_fin)}</td>
                  <td><span className="font-semibold text-tinta">{r.cuestionario}</span> <Insignia className="ml-1 cifra">{r.codigo_cuestionario}</Insignia></td>
                  <td>{r.curso ?? "—"} <span className="text-suave">{r.periodo}</span></td>
                  <td className="cifra">{r.numero_intento}</td>
                  <td className="cifra text-right font-semibold">{fmtNota(r.nota_sobre_5)}</td>
                  <td><EstadoAprobado aprobado={r.aprobado} /></td>
                  <td><Link to={`/resultados/${r.id_intento}`} className="text-sm font-semibold text-petroleo hover:underline">Ver detalle</Link></td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        </>
      )}
    </>
  );
}
