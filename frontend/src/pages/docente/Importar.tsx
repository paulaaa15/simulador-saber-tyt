import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, CircleX, Copy, FileSpreadsheet, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { api, mensajeError } from "../../api/client";
import type { Pagina, Simulacro } from "../../api/tipos";
import { Boton, Campo, cn, Encabezado, Insignia, Selector, Tabla, Tarjeta } from "../../components/ui";
import { fmtFechaHora } from "../../lib/formato";

interface Fila { fila: number; estado: "VALIDA" | "DUPLICADA" | "ERROR"; campo: string | null; motivo: string | null; categoria: string | null; enunciado: string | null }
interface ResultadoValidacion { total_filas: number; filas_validas: number; filas_duplicadas: number; filas_con_error: number; filas: Fila[]; id_importacion?: number }

const TONO = { VALIDA: "exito", DUPLICADA: "alerta", ERROR: "error" } as const;
const TEXTO = { VALIDA: "Válida", DUPLICADA: "Duplicada", ERROR: "Error" };

export default function Importar() {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [simulacro, setSimulacro] = useState("");
  const [resultado, setResultado] = useState<ResultadoValidacion | null>(null);
  const [confirmado, setConfirmado] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);

  const sims = useQuery({ queryKey: ["simulacros", "importar"], queryFn: async () => (await api.get<Pagina<Simulacro>>("/simulacros/", { params: { tamano: 100 } })).data.results });
  const historial = useQuery({ queryKey: ["importaciones"], queryFn: async () => (await api.get<Pagina<Record<string, string | number>>>("/importaciones/")).data.results });

  const enviar = (paso: "validar" | "confirmar") => {
    const fd = new FormData();
    fd.append("archivo", archivo!);
    fd.append("id_cuestionario", simulacro);
    return api.post<ResultadoValidacion>(`/importaciones/${paso}/`, fd).then((r) => r.data);
  };
  const validar = useMutation({ mutationFn: () => enviar("validar"), onSuccess: (r) => { setResultado(r); setConfirmado(false); }, onError: (e) => toast.error(mensajeError(e)) });
  const confirmar = useMutation({
    mutationFn: () => enviar("confirmar"),
    onSuccess: (r) => {
      setResultado(r);
      setConfirmado(true);
      toast.success(`Importación registrada: ${r.filas_validas} pregunta(s) nuevas en el banco.`);
      qc.invalidateQueries({ queryKey: ["importaciones"] });
      qc.invalidateQueries({ queryKey: ["preguntas"] });
      qc.invalidateQueries({ queryKey: ["simulacros"] });
    },
    onError: (e) => toast.error(mensajeError(e)),
  });

  function elegir(f?: File | null) {
    if (!f) return;
    if (!f.name.toLowerCase().endsWith(".xlsx")) return toast.error("Seleccione un archivo de Excel (.xlsx).");
    setArchivo(f);
    setResultado(null);
    setConfirmado(false);
  }

  return (
    <>
      <Encabezado eyebrow="Banco de preguntas" titulo="Importar desde Excel" subtitulo="1. Elija el simulacro y el archivo. 2. Valide: el sistema revisa fila por fila sin guardar. 3. Confirme para crear las preguntas válidas." />
      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <Tarjeta className="h-fit p-6">
          <Campo etiqueta="Simulacro destino" ayuda="Las preguntas válidas se agregan al banco y a este simulacro.">
            <Selector value={simulacro} onChange={(e) => setSimulacro(e.target.value)}>
              <option value="">Seleccione…</option>
              {sims.data?.map((s) => <option key={s.id_cuestionario} value={s.id_cuestionario} disabled={s.total_intentos > 0}>{s.codigo} · {s.nombre}{s.total_intentos > 0 ? " (con intentos)" : ""}</option>)}
            </Selector>
          </Campo>
          <div
            onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }} onDragLeave={() => setArrastrando(false)}
            onDrop={(e) => { e.preventDefault(); setArrastrando(false); elegir(e.dataTransfer.files[0]); }}
            onClick={() => input.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && input.current?.click()}
            className={cn("mt-5 flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed px-5 py-8 text-center transition",
              arrastrando ? "border-petroleo bg-petroleo-claro/50" : "border-borde hover:border-pizarra/40 hover:bg-arena/40")}>
            <FileSpreadsheet className="size-9 text-petroleo" />
            <p className="mt-3 text-sm font-semibold text-tinta">{archivo ? archivo.name : "Arrastre el archivo aquí o haga clic"}</p>
            <p className="mt-1 text-xs text-suave">Hoja «Preguntas»: categoria, tipo, pregunta, opcion_a…d, respuesta_correcta, puntaje</p>
            <input ref={input} type="file" accept=".xlsx" hidden onChange={(e) => elegir(e.target.files?.[0])} />
          </div>
          <div className="mt-5 grid gap-2">
            <Boton variante="oscuro" icono={<Upload className="size-4" />} disabled={!archivo} cargando={validar.isPending} onClick={() => validar.mutate()}>Validar archivo</Boton>
            <Boton disabled={!resultado || !simulacro || confirmado || !resultado.filas_validas} cargando={confirmar.isPending} onClick={() => confirmar.mutate()}>
              Confirmar e importar {resultado ? `${resultado.filas_validas} válidas` : ""}
            </Boton>
          </div>
        </Tarjeta>

        <div>
          {!resultado ? (
            <Tarjeta className="grid h-full min-h-[260px] place-items-center p-8 text-center text-sm text-suave">
              <div>
                <p className="titulo text-lg font-semibold text-tinta">Vista previa de la validación</p>
                <p className="mt-1">Aquí verá cada fila con su estado: válida, duplicada o con error (campo y motivo).</p>
              </div>
            </Tarjeta>
          ) : (
            <>
              <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  { e: "Filas", v: resultado.total_filas, c: "text-tinta" },
                  { e: "Válidas", v: resultado.filas_validas, c: "text-petroleo" },
                  { e: "Duplicadas", v: resultado.filas_duplicadas, c: "text-ambar" },
                  { e: "Con error", v: resultado.filas_con_error, c: "text-terracota" },
                ].map((x) => (
                  <Tarjeta key={x.e} className="p-4"><p className="text-xs font-semibold text-suave">{x.e}</p><p className={cn("cifra mt-1 text-2xl font-semibold", x.c)}>{x.v}</p></Tarjeta>
                ))}
              </div>
              {confirmado && <p className="mb-4 rounded-xl bg-petroleo-claro px-4 py-3 text-sm font-medium text-petroleo">Importación #{resultado.id_importacion} confirmada y registrada en la base de datos.</p>}
              <Tabla>
                <thead><tr><th>Fila</th><th>Estado</th><th>Pregunta</th><th>Detalle</th></tr></thead>
                <tbody>
                  {resultado.filas.map((f) => (
                    <tr key={f.fila}>
                      <td className="cifra">{f.fila}</td>
                      <td><Insignia tono={TONO[f.estado]}>{f.estado === "VALIDA" ? <CircleCheck className="size-3" /> : f.estado === "DUPLICADA" ? <Copy className="size-3" /> : <CircleX className="size-3" />}{TEXTO[f.estado]}</Insignia></td>
                      <td className="max-w-[340px]"><p className="line-clamp-2">{f.enunciado || "—"}</p><p className="text-xs text-suave">{f.categoria}</p></td>
                      <td className="text-sm">{f.motivo ? <><b className="text-pizarra">{f.campo}:</b> {f.motivo}</> : <span className="text-suave">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </Tabla>
            </>
          )}
        </div>
      </div>

      <h2 className="mt-10 mb-4 text-2xl font-semibold text-tinta">Historial de importaciones</h2>
      <Tabla>
        <thead><tr><th>#</th><th>Fecha</th><th>Archivo</th><th>Simulacro</th><th>Usuario</th><th className="text-right">Válidas</th><th className="text-right">Duplicadas</th><th className="text-right">Errores</th></tr></thead>
        <tbody>
          {historial.data?.length ? historial.data.map((h) => (
            <tr key={h.id_importacion}>
              <td className="cifra">{h.id_importacion}</td><td className="whitespace-nowrap text-suave">{fmtFechaHora(String(h.fecha))}</td><td>{h.archivo}</td>
              <td className="cifra">{h.cuestionario}</td><td>{h.usuario}</td>
              <td className="cifra text-right">{h.filas_validas}</td><td className="cifra text-right">{h.filas_duplicadas}</td><td className="cifra text-right">{h.filas_con_error}</td>
            </tr>
          )) : <tr><td colSpan={8} className="text-center text-suave">Aún no hay importaciones.</td></tr>}
        </tbody>
      </Tabla>
    </>
  );
}
