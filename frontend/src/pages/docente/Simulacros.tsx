import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpenCheck, CalendarClock, ListChecks, Lock, Pencil, Plus, Search, Send, Trash2, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api, mensajeError } from "../../api/client";
import type { Pagina, Pregunta, Simulacro } from "../../api/tipos";
import { useAuth } from "../../auth/AuthContext";
import {
  AreaTexto, Boton, Campo, Cargando, cn, Confirmar, Encabezado, Entrada, ErrorCaja, Insignia, Interruptor, Modal, Selector, TarjetaTilt, Vacio,
} from "../../components/ui";
import { aInputLocal, deInputLocal, ESTADO_SIMULACRO, fmtFecha, fmtNota } from "../../lib/formato";
import { useCategorias } from "./Preguntas";

type Form = Omit<Simulacro, "id_cuestionario" | "docente_nombre" | "total_preguntas" | "puntaje_total" | "total_intentos" | "abierto" | "intentos_usados" | "intento_en_curso" | "mejor_nota" | "id_docente"> & { id_cuestionario?: number };

function vacio(): Form {
  const hoy = new Date();
  const fin = new Date(Date.now() + 30 * 864e5);
  return {
    codigo: "", nombre: "", descripcion: "", fecha_apertura: hoy.toISOString(), fecha_cierre: fin.toISOString(), tiempo_limite_minutos: 30,
    intentos_permitidos: 2, calificacion_maxima: "5.00", calificacion_aprobacion: "3.00", mezclar_preguntas: true, mezclar_respuestas: false,
    permitir_revision: true, estado: "BORRADOR",
  };
}

function FormularioSimulacro({ inicial, onCerrar }: { inicial: Form | null; onCerrar: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState<Form | null>(inicial);
  useEffect(() => setF(inicial), [inicial]);
  const guardar = useMutation({
    mutationFn: async (d: Form) => {
      const { id_cuestionario, ...cuerpo } = d;
      return id_cuestionario ? api.patch(`/simulacros/${id_cuestionario}/`, cuerpo) : api.post("/simulacros/", cuerpo);
    },
    onSuccess: () => {
      toast.success("Simulacro guardado.");
      qc.invalidateQueries({ queryKey: ["simulacros"] });
      onCerrar();
    },
    onError: (e) => toast.error(mensajeError(e)),
  });
  if (!f) return null;
  const set = (c: Partial<Form>) => setF({ ...f, ...c });
  return (
    <Modal abierto={!!f} onCerrar={onCerrar} ancho="max-w-2xl" titulo={f.id_cuestionario ? "Editar simulacro" : "Nuevo simulacro"}
      descripcion="Reglas: cierre posterior a la apertura, aprobación entre 0 y la máxima, tiempo e intentos mayores que 0."
      pie={<><Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton><Boton cargando={guardar.isPending} onClick={() => guardar.mutate(f)}>Guardar</Boton></>}>
      <div className="grid gap-4 md:grid-cols-[160px_1fr]">
        <Campo etiqueta="Código"><Entrada value={f.codigo} placeholder="TYT-2026-XX1" onChange={(e) => set({ codigo: e.target.value.toUpperCase() })} /></Campo>
        <Campo etiqueta="Nombre"><Entrada value={f.nombre} onChange={(e) => set({ nombre: e.target.value })} /></Campo>
      </div>
      <Campo etiqueta="Descripción" className="mt-4"><AreaTexto value={f.descripcion ?? ""} onChange={(e) => set({ descripcion: e.target.value })} /></Campo>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Campo etiqueta="Apertura"><Entrada type="datetime-local" value={aInputLocal(f.fecha_apertura)} onChange={(e) => set({ fecha_apertura: deInputLocal(e.target.value) })} /></Campo>
        <Campo etiqueta="Cierre"><Entrada type="datetime-local" value={aInputLocal(f.fecha_cierre)} onChange={(e) => set({ fecha_cierre: deInputLocal(e.target.value) })} /></Campo>
        <Campo etiqueta="Tiempo límite (minutos)"><Entrada type="number" min={1} value={f.tiempo_limite_minutos} onChange={(e) => set({ tiempo_limite_minutos: Number(e.target.value) })} /></Campo>
        <Campo etiqueta="Intentos permitidos"><Entrada type="number" min={1} value={f.intentos_permitidos} onChange={(e) => set({ intentos_permitidos: Number(e.target.value) })} /></Campo>
        <Campo etiqueta="Calificación máxima"><Entrada type="number" step="0.1" value={f.calificacion_maxima} onChange={(e) => set({ calificacion_maxima: e.target.value })} /></Campo>
        <Campo etiqueta="Calificación para aprobar"><Entrada type="number" step="0.1" value={f.calificacion_aprobacion} onChange={(e) => set({ calificacion_aprobacion: e.target.value })} /></Campo>
        <Campo etiqueta="Estado" ayuda="Para publicarlo (Disponible) debe tener preguntas.">
          <Selector value={f.estado} onChange={(e) => set({ estado: e.target.value as Form["estado"] })}>
            {Object.entries(ESTADO_SIMULACRO).map(([k, v]) => <option key={k} value={k}>{v.texto}</option>)}
          </Selector>
        </Campo>
      </div>
      <div className="mt-5 grid gap-3 rounded-xl bg-arena/60 p-4">
        <Interruptor activo={f.mezclar_preguntas} onChange={(v) => set({ mezclar_preguntas: v })} etiqueta="Mezclar el orden de las preguntas en cada intento" />
        <Interruptor activo={f.mezclar_respuestas} onChange={(v) => set({ mezclar_respuestas: v })} etiqueta="Mezclar el orden de las opciones" />
        <Interruptor activo={f.permitir_revision} onChange={(v) => set({ permitir_revision: v })} etiqueta="Permitir que el estudiante revise respuestas al finalizar" />
      </div>
    </Modal>
  );
}

function AsignarPreguntas({ simulacro, onCerrar }: { simulacro: Simulacro | null; onCerrar: () => void }) {
  const qc = useQueryClient();
  const cats = useCategorias();
  const [eje, setEje] = useState("");
  const [texto, setTexto] = useState("");
  const [sel, setSel] = useState<number[]>([]);
  const banco = useQuery({
    queryKey: ["preguntas", "todas-activas"], enabled: !!simulacro,
    queryFn: async () => (await api.get<Pagina<Pregunta>>("/preguntas/", { params: { estado: "ACTIVA", tamano: 200 } })).data.results,
  });
  const actuales = useQuery({
    queryKey: ["simulacro-preguntas", simulacro?.id_cuestionario], enabled: !!simulacro,
    queryFn: async () => (await api.get<{ id_pregunta: number }[]>(`/simulacros/${simulacro!.id_cuestionario}/preguntas/`)).data,
  });
  useEffect(() => { if (actuales.data) setSel(actuales.data.map((x) => x.id_pregunta)); }, [actuales.data]);
  const bloqueado = (simulacro?.total_intentos ?? 0) > 0;
  const guardar = useMutation({
    mutationFn: () => api.put(`/simulacros/${simulacro!.id_cuestionario}/preguntas/`, { preguntas: sel.map((id_pregunta) => ({ id_pregunta })) }),
    onSuccess: () => {
      toast.success(`Se asignaron ${sel.length} preguntas.`);
      qc.invalidateQueries({ queryKey: ["simulacros"] });
      qc.invalidateQueries({ queryKey: ["simulacro-preguntas"] });
      onCerrar();
    },
    onError: (e) => toast.error(mensajeError(e)),
  });
  const lista = useMemo(() => (banco.data ?? []).filter((p) => (!eje || String(p.id_categoria) === eje) && (!texto || p.enunciado.toLowerCase().includes(texto.toLowerCase()))), [banco.data, eje, texto]);
  const alternar = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <Modal abierto={!!simulacro} onCerrar={onCerrar} ancho="max-w-3xl" titulo="Preguntas del simulacro" descripcion={simulacro ? `${simulacro.codigo} · ${simulacro.nombre}` : ""}
      pie={<>
        <span className="mr-auto self-center text-sm text-suave"><b className="cifra text-tinta">{sel.length}</b> seleccionadas</span>
        <Boton variante="secundario" onClick={onCerrar}>Cerrar</Boton>
        <Boton disabled={bloqueado} cargando={guardar.isPending} onClick={() => guardar.mutate()}>Guardar selección</Boton>
      </>}>
      {bloqueado && (
        <div className="mb-4 flex gap-3 rounded-xl bg-ambar-claro px-4 py-3 text-sm text-[#8a5c17]">
          <Lock className="mt-0.5 size-4 shrink-0" /> Este simulacro ya tiene intentos: sus preguntas no se pueden cambiar para no alterar las calificaciones.
        </div>
      )}
      <div className="mb-3 grid gap-2 md:grid-cols-[1fr_220px]">
        <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-suave" /><Entrada className="pl-9" placeholder="Buscar…" value={texto} onChange={(e) => setTexto(e.target.value)} /></div>
        <Selector value={eje} onChange={(e) => setEje(e.target.value)}>
          <option value="">Todos los ejes</option>
          {cats.data?.map((c) => <option key={c.id_categoria} value={c.id_categoria}>{c.nombre}</option>)}
        </Selector>
      </div>
      {banco.isLoading || actuales.isLoading ? <Cargando filas={4} /> : (
        <ul className="max-h-[48dvh] divide-y divide-borde/70 overflow-y-auto rounded-xl border border-borde">
          {lista.map((p) => {
            const activa = sel.includes(p.id_pregunta);
            return (
              <li key={p.id_pregunta}>
                <label className={cn("flex cursor-pointer items-start gap-3 px-4 py-3 hover:bg-arena/40", activa && "bg-petroleo-claro/40", bloqueado && "cursor-not-allowed")}>
                  <input type="checkbox" className="mt-1 size-4 accent-[#2c7a7b]" checked={activa} disabled={bloqueado} onChange={() => alternar(p.id_pregunta)} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-tinta">{p.enunciado}</span>
                    <span className="text-xs text-suave">{p.categoria_nombre} · {p.tipo === "MULTIPLE" ? "Selección múltiple" : "V/F"} · {fmtNota(p.puntaje)} pt</span>
                  </span>
                  {activa && <span className="cifra text-xs font-semibold text-petroleo">#{sel.indexOf(p.id_pregunta) + 1}</span>}
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}

export default function SimulacrosGestion() {
  const { puede } = useAuth();
  const qc = useQueryClient();
  const [estado, setEstado] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [asignar, setAsignar] = useState<Simulacro | null>(null);
  const [eliminar, setEliminar] = useState<Simulacro | null>(null);
  const q = useQuery({
    queryKey: ["simulacros", "gestion", estado],
    queryFn: async () => (await api.get<Pagina<Simulacro>>("/simulacros/", { params: { estado, tamano: 100 } })).data.results,
  });
  const cambiarEstado = useMutation({
    mutationFn: ({ s, nuevo }: { s: Simulacro; nuevo: Simulacro["estado"] }) => api.patch(`/simulacros/${s.id_cuestionario}/`, { estado: nuevo }),
    onSuccess: () => { toast.success("Estado actualizado."); qc.invalidateQueries({ queryKey: ["simulacros"] }); },
    onError: (e) => toast.error(mensajeError(e)),
  });
  const borrar = useMutation({
    mutationFn: (s: Simulacro) => api.delete(`/simulacros/${s.id_cuestionario}/`),
    onSuccess: () => { toast.success("Simulacro eliminado."); qc.invalidateQueries({ queryKey: ["simulacros"] }); setEliminar(null); },
    onError: (e) => { toast.error(mensajeError(e)); setEliminar(null); },
  });

  return (
    <>
      <Encabezado eyebrow="Simulacros" titulo="Gestión de simulacros" subtitulo="Configure tiempos, intentos y reglas de aprobación; asigne preguntas y publíquelos para los estudiantes."
        acciones={<>
          <Selector value={estado} onChange={(e) => setEstado(e.target.value)} className="w-44">
            <option value="">Todos los estados</option>
            {Object.entries(ESTADO_SIMULACRO).map(([k, v]) => <option key={k} value={k}>{v.texto}</option>)}
          </Selector>
          {puede("cuestionarios", "crear") && <Boton icono={<Plus className="size-4" />} onClick={() => setForm(vacio())}>Nuevo simulacro</Boton>}
        </>} />
      {q.isLoading ? <Cargando /> : q.isError ? <ErrorCaja mensaje={mensajeError(q.error)} /> : !q.data?.length ? (
        <Vacio icono={<BookOpenCheck />} titulo="No hay simulacros" texto="Cree el primero con el botón «Nuevo simulacro»." />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {q.data.map((s) => (
            <TarjetaTilt key={s.id_cuestionario} intensidad={4}>
              <div className="flex h-full flex-col p-6">
                <div className="flex items-center justify-between gap-2">
                  <Insignia tono="oscuro" className="cifra">{s.codigo}</Insignia>
                  <Insignia tono={ESTADO_SIMULACRO[s.estado].tono}>{ESTADO_SIMULACRO[s.estado].texto}</Insignia>
                </div>
                <h3 className="mt-3 text-xl font-semibold leading-snug text-tinta">{s.nombre}</h3>
                <p className="mt-1 text-xs text-suave">Docente: {s.docente_nombre}</p>
                <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <div className="flex items-center gap-2 text-pizarra"><ListChecks className="size-4" /><span className="cifra">{s.total_preguntas}</span> preguntas</div>
                  <div className="flex items-center gap-2 text-pizarra"><Users className="size-4" /><span className="cifra">{s.total_intentos}</span> intentos</div>
                  <div className="col-span-2 flex items-center gap-2 text-pizarra"><CalendarClock className="size-4" />{fmtFecha(s.fecha_apertura)} → {fmtFecha(s.fecha_cierre)}</div>
                </dl>
                <p className="mt-3 text-xs text-suave">{s.tiempo_limite_minutos} min · {s.intentos_permitidos} intento(s) · aprueba con {fmtNota(s.calificacion_aprobacion)}/{fmtNota(s.calificacion_maxima)}</p>
                <div className="mt-auto flex flex-wrap gap-1.5 pt-5">
                  {puede("cuestionarios", "editar") && <>
                    <Boton tamano="sm" variante="secundario" icono={<Pencil className="size-3.5" />} onClick={() => setForm({ ...s })}>Editar</Boton>
                    <Boton tamano="sm" variante="secundario" icono={<ListChecks className="size-3.5" />} onClick={() => setAsignar(s)}>Preguntas</Boton>
                    {s.estado !== "DISPONIBLE" ? (
                      <Boton tamano="sm" icono={<Send className="size-3.5" />} onClick={() => cambiarEstado.mutate({ s, nuevo: "DISPONIBLE" })}>Publicar</Boton>
                    ) : (
                      <Boton tamano="sm" variante="oscuro" onClick={() => cambiarEstado.mutate({ s, nuevo: "CERRADO" })}>Cerrar</Boton>
                    )}
                  </>}
                  {puede("cuestionarios", "eliminar") && <Boton tamano="sm" variante="fantasma" className="ml-auto text-terracota" onClick={() => setEliminar(s)} aria-label="Eliminar" icono={<Trash2 className="size-4" />} />}
                </div>
              </div>
            </TarjetaTilt>
          ))}
        </div>
      )}
      <FormularioSimulacro inicial={form} onCerrar={() => setForm(null)} />
      <AsignarPreguntas simulacro={asignar} onCerrar={() => setAsignar(null)} />
      <Confirmar abierto={!!eliminar} onCerrar={() => setEliminar(null)} peligro textoBoton="Eliminar" titulo="¿Eliminar el simulacro?" cargando={borrar.isPending}
        onConfirmar={() => eliminar && borrar.mutate(eliminar)}
        texto={<>Se eliminará <b>{eliminar?.nombre}</b>. Si ya tiene intentos, el sistema no lo permitirá; en ese caso ciérrelo.</>} />
    </>
  );
}
