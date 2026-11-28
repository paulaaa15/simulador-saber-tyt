import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, Lock, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, mensajeError } from "../../api/client";
import type { Categoria, Opcion, Pagina, Pregunta } from "../../api/tipos";
import { useAuth } from "../../auth/AuthContext";
import {
  AreaTexto, Boton, Campo, Cargando, cn, Confirmar, Encabezado, Entrada, ErrorCaja, Insignia, Modal, Paginador, Selector, Tarjeta, Vacio,
} from "../../components/ui";

export function useCategorias() {
  return useQuery({ queryKey: ["categorias"], queryFn: async () => (await api.get<Categoria[]>("/categorias/")).data });
}

type Borrador = {
  id_pregunta?: number;
  id_categoria: number | "";
  tipo: "MULTIPLE" | "VERDADERO_FALSO";
  competencia: string;
  texto_base: string;
  enunciado: string;
  retroalimentacion: string;
  puntaje: string;
  estado: "ACTIVA" | "INACTIVA";
  opciones: Opcion[];
  protegida?: boolean;
};

const nuevaPregunta = (): Borrador => ({
  id_categoria: "", tipo: "MULTIPLE", competencia: "", texto_base: "", enunciado: "", retroalimentacion: "", puntaje: "1", estado: "ACTIVA",
  opciones: "ABCD".split("").map((l, i) => ({ letra: l, texto_opcion: "", es_correcta: i === 0 })),
});

function Editor({ inicial, onCerrar }: { inicial: Borrador | null; onCerrar: () => void }) {
  const qc = useQueryClient();
  const cats = useCategorias();
  const [b, setB] = useState<Borrador | null>(inicial);
  useEffect(() => setB(inicial), [inicial]);

  const guardar = useMutation({
    mutationFn: async (d: Borrador) => {
      const cuerpo = {
        id_categoria: d.id_categoria, tipo: d.tipo, competencia: d.competencia || null, texto_base: d.texto_base || null,
        enunciado: d.enunciado, retroalimentacion: d.retroalimentacion || null, puntaje: d.puntaje, estado: d.estado,
        opciones: d.opciones.filter((o) => o.texto_opcion.trim()).map(({ letra, texto_opcion, es_correcta }) => ({ letra, texto_opcion: texto_opcion.trim(), es_correcta })),
      };
      if (d.protegida) delete (cuerpo as Partial<typeof cuerpo>).puntaje;
      return d.id_pregunta ? api.patch(`/preguntas/${d.id_pregunta}/`, cuerpo) : api.post("/preguntas/", cuerpo);
    },
    onSuccess: () => {
      toast.success(b?.id_pregunta ? "Pregunta actualizada." : "Pregunta creada.");
      qc.invalidateQueries({ queryKey: ["preguntas"] });
      qc.invalidateQueries({ queryKey: ["categorias"] });
      onCerrar();
    },
    onError: (e) => toast.error(mensajeError(e)),
  });

  if (!b) return null;
  const set = (c: Partial<Borrador>) => setB({ ...b, ...c });
  const cambiarTipo = (tipo: Borrador["tipo"]) =>
    set({
      tipo,
      opciones: tipo === "VERDADERO_FALSO"
        ? [{ letra: "A", texto_opcion: "Verdadero", es_correcta: true }, { letra: "B", texto_opcion: "Falso", es_correcta: false }]
        : "ABCD".split("").map((l, i) => b.opciones[i] ?? { letra: l, texto_opcion: "", es_correcta: false }),
    });
  const opcion = (i: number, c: Partial<Opcion>) => set({ opciones: b.opciones.map((o, j) => (j === i ? { ...o, ...c } : c.es_correcta ? { ...o, es_correcta: false } : o)) });

  return (
    <Modal abierto={!!b} onCerrar={onCerrar} ancho="max-w-2xl" titulo={b.id_pregunta ? `Editar pregunta #${b.id_pregunta}` : "Nueva pregunta"}
      descripcion="Los cambios se guardan en la base de datos MariaDB."
      pie={<>
        <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
        <Boton cargando={guardar.isPending} onClick={() => guardar.mutate(b)}>{b.id_pregunta ? "Guardar cambios" : "Crear pregunta"}</Boton>
      </>}>
      {b.protegida && (
        <div className="mb-5 flex gap-3 rounded-xl bg-ambar-claro px-4 py-3 text-sm text-[#8a5c17]">
          <Lock className="mt-0.5 size-4 shrink-0" />
          <p>Esta pregunta ya tiene respuestas de estudiantes. Para proteger los resultados históricos no se puede cambiar el tipo, el puntaje ni la respuesta correcta. Sí puede corregir textos.</p>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <Campo etiqueta="Eje temático (categoría)">
          <Selector value={b.id_categoria} onChange={(e) => set({ id_categoria: Number(e.target.value) })}>
            <option value="">Seleccione…</option>
            {cats.data?.filter((c) => c.estado === "ACTIVA").map((c) => <option key={c.id_categoria} value={c.id_categoria}>{c.nombre}</option>)}
          </Selector>
        </Campo>
        <Campo etiqueta="Competencia" ayuda="Opcional. Ej.: Porcentajes">
          <Entrada value={b.competencia} onChange={(e) => set({ competencia: e.target.value })} />
        </Campo>
        <Campo etiqueta="Tipo">
          <Selector value={b.tipo} disabled={b.protegida} onChange={(e) => cambiarTipo(e.target.value as Borrador["tipo"])}>
            <option value="MULTIPLE">Selección múltiple (única respuesta)</option>
            <option value="VERDADERO_FALSO">Verdadero o falso</option>
          </Selector>
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Puntaje"><Entrada type="number" min="0.5" step="0.5" value={b.puntaje} disabled={b.protegida} onChange={(e) => set({ puntaje: e.target.value })} /></Campo>
          <Campo etiqueta="Estado">
            <Selector value={b.estado} onChange={(e) => set({ estado: e.target.value as Borrador["estado"] })}>
              <option value="ACTIVA">Activa</option><option value="INACTIVA">Inactiva</option>
            </Selector>
          </Campo>
        </div>
        <Campo etiqueta="Texto base" ayuda="Opcional: lectura o contexto que acompaña la pregunta." className="md:col-span-2">
          <AreaTexto value={b.texto_base} onChange={(e) => set({ texto_base: e.target.value })} />
        </Campo>
        <Campo etiqueta="Enunciado" className="md:col-span-2">
          <AreaTexto value={b.enunciado} onChange={(e) => set({ enunciado: e.target.value })} placeholder="Escriba la pregunta…" />
        </Campo>
      </div>
      <p className="mt-5 mb-2 text-[13px] font-semibold text-pizarra">Opciones · marque la correcta</p>
      <div className="space-y-2">
        {b.opciones.map((o, i) => (
          <div key={o.letra} className={cn("flex items-center gap-3 rounded-xl border-2 p-2 pr-3 transition", o.es_correcta ? "border-petroleo bg-petroleo-claro/50" : "border-borde")}>
            <button type="button" disabled={b.protegida} onClick={() => opcion(i, { es_correcta: true })} aria-label={`Marcar ${o.letra} como correcta`}
              className={cn("cifra grid size-9 shrink-0 place-items-center rounded-lg font-bold transition cursor-pointer disabled:cursor-not-allowed", o.es_correcta ? "bg-petroleo text-white" : "bg-arena text-pizarra hover:bg-arena-2")}>
              {o.es_correcta ? <CircleCheck className="size-4" /> : o.letra}
            </button>
            <Entrada value={o.texto_opcion} onChange={(e) => opcion(i, { texto_opcion: e.target.value })} placeholder={`Texto de la opción ${o.letra}`}
              className="border-0 bg-transparent focus:ring-0" disabled={b.tipo === "VERDADERO_FALSO"} />
          </div>
        ))}
      </div>
      {b.tipo === "MULTIPLE" && !b.protegida && (
        <p className="mt-2 text-xs text-suave">Puede dejar vacías C y D para usar solo 2 o 3 opciones (se quitarán al guardar).</p>
      )}
      <Campo etiqueta="Retroalimentación" ayuda="Se muestra al estudiante al revisar el intento." className="mt-4">
        <AreaTexto value={b.retroalimentacion} onChange={(e) => set({ retroalimentacion: e.target.value })} />
      </Campo>
    </Modal>
  );
}

export default function Preguntas() {
  const { puede } = useAuth();
  const qc = useQueryClient();
  const cats = useCategorias();
  const [filtros, setFiltros] = useState({ categoria: "", tipo: "", q: "", page: 1 });
  const [busqueda, setBusqueda] = useState("");
  const [editando, setEditando] = useState<Borrador | null>(null);
  const [eliminar, setEliminar] = useState<Pregunta | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setFiltros((f) => ({ ...f, q: busqueda, page: 1 })), 300);
    return () => clearTimeout(t);
  }, [busqueda]);

  const q = useQuery({
    queryKey: ["preguntas", filtros],
    queryFn: async () => (await api.get<Pagina<Pregunta>>("/preguntas/", { params: { ...filtros, tamano: 10 } })).data,
    placeholderData: keepPreviousData,
  });

  const borrar = useMutation({
    mutationFn: (p: Pregunta) => api.delete(`/preguntas/${p.id_pregunta}/`),
    onSuccess: () => {
      toast.success("Pregunta eliminada de la base de datos.");
      qc.invalidateQueries({ queryKey: ["preguntas"] });
      setEliminar(null);
    },
    onError: (e) => {
      toast.error(mensajeError(e));
      setEliminar(null);
    },
  });

  const abrir = (p: Pregunta) =>
    setEditando({
      id_pregunta: p.id_pregunta, id_categoria: p.id_categoria, tipo: p.tipo, competencia: p.competencia ?? "", texto_base: p.texto_base ?? "",
      enunciado: p.enunciado, retroalimentacion: p.retroalimentacion ?? "", puntaje: p.puntaje, estado: p.estado, protegida: p.tiene_respuestas,
      opciones: p.tipo === "MULTIPLE" ? "ABCD".split("").map((l) => p.opciones.find((o) => o.letra === l) ?? { letra: l, texto_opcion: "", es_correcta: false }) : p.opciones,
    });

  function guardarBorrador(b: Borrador | null) {
    if (!b) return setEditando(null);
    setEditando(null);
  }

  const total = q.data?.count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / 10));

  return (
    <>
      <Encabezado eyebrow="Banco de preguntas" titulo="Preguntas" subtitulo="Cree, edite y organice las preguntas por eje temático. Las preguntas ya respondidas quedan protegidas."
        acciones={puede("banco", "crear") && <Boton icono={<Plus className="size-4" />} onClick={() => setEditando(nuevaPregunta())}>Nueva pregunta</Boton>} />

      <Tarjeta className="mb-5 grid gap-3 p-4 md:grid-cols-[1fr_220px_200px]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-suave" />
          <Entrada placeholder="Buscar en el enunciado o la competencia…" className="pl-9" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </div>
        <Selector value={filtros.categoria} onChange={(e) => setFiltros({ ...filtros, categoria: e.target.value, page: 1 })}>
          <option value="">Todos los ejes</option>
          {cats.data?.map((c) => <option key={c.id_categoria} value={c.id_categoria}>{c.nombre} ({c.total_preguntas})</option>)}
        </Selector>
        <Selector value={filtros.tipo} onChange={(e) => setFiltros({ ...filtros, tipo: e.target.value, page: 1 })}>
          <option value="">Todos los tipos</option>
          <option value="MULTIPLE">Selección múltiple</option>
          <option value="VERDADERO_FALSO">Verdadero o falso</option>
        </Selector>
      </Tarjeta>

      {q.isLoading ? <Cargando filas={5} /> : q.isError ? <ErrorCaja mensaje={mensajeError(q.error)} reintentar={() => q.refetch()} /> : !q.data?.results.length ? (
        <Vacio titulo="No hay preguntas con esos filtros" texto="Cambie los filtros o cree una pregunta nueva." />
      ) : (
        <div className={cn("space-y-3 transition-opacity", q.isFetching && "opacity-60")}>
          {q.data.results.map((p) => (
            <Tarjeta key={p.id_pregunta} className="p-5">
              <div className="flex flex-wrap items-start gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="cifra text-xs font-semibold text-suave">#{p.id_pregunta}</span>
                    <Insignia>{p.categoria_nombre}</Insignia>
                    {p.competencia && <Insignia className="bg-transparent border border-borde">{p.competencia}</Insignia>}
                    <Insignia tono={p.tipo === "MULTIPLE" ? "neutro" : "alerta"}>{p.tipo === "MULTIPLE" ? "Selección múltiple" : "V / F"}</Insignia>
                    {p.estado === "INACTIVA" && <Insignia tono="error">Inactiva</Insignia>}
                    {p.tiene_respuestas && <Insignia tono="oscuro"><Lock className="size-3" /> Con respuestas</Insignia>}
                  </div>
                  <p className="mt-2.5 text-[15px] font-medium text-tinta">{p.enunciado}</p>
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {p.opciones.map((o) => (
                      <span key={o.letra} className={cn(o.es_correcta ? "font-semibold text-petroleo" : "text-suave")}>
                        <span className="cifra">{o.letra})</span> {o.texto_opcion}
                      </span>
                    ))}
                  </div>
                  {p.usada_en.length > 0 && <p className="mt-2 text-xs text-suave">En simulacros: {p.usada_en.join(", ")}</p>}
                </div>
                <div className="flex gap-1">
                  {puede("banco", "editar") && <Boton variante="fantasma" tamano="sm" icono={<Pencil className="size-4" />} onClick={() => abrir(p)}>Editar</Boton>}
                  {puede("banco", "eliminar") && <Boton variante="fantasma" tamano="sm" className="text-terracota" icono={<Trash2 className="size-4" />} onClick={() => setEliminar(p)} aria-label="Eliminar" />}
                </div>
              </div>
            </Tarjeta>
          ))}
          <Paginador pagina={filtros.page} paginas={paginas} total={total} onCambiar={(page) => setFiltros({ ...filtros, page })} />
        </div>
      )}

      <Editor inicial={editando} onCerrar={() => guardarBorrador(null)} />
      <Confirmar abierto={!!eliminar} onCerrar={() => setEliminar(null)} peligro titulo="¿Eliminar esta pregunta?" textoBoton="Eliminar" cargando={borrar.isPending}
        onConfirmar={() => eliminar && borrar.mutate(eliminar)}
        texto={<>
          <p className="font-medium">{eliminar?.enunciado}</p>
          <p className="mt-2 text-suave">Se borrará de la base de datos. Si la pregunta está en un simulacro o ya fue respondida, el sistema no lo permitirá para proteger los resultados.</p>
        </>} />
    </>
  );
}
