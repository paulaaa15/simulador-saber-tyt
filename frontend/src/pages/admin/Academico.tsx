import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api, mensajeError } from "../../api/client";
import type { Pagina } from "../../api/tipos";
import { Boton, Campo, Cargando, Encabezado, Entrada, Insignia, Modal, Pestanas, Selector, Tabla } from "../../components/ui";
import { fmtFecha } from "../../lib/formato";

interface Periodo { id_periodo: number; anio: number; nombre: string; fecha_inicio: string; fecha_fin: string; activo: boolean }
interface Curso { id_curso: number; nombre: string; programa: string; id_periodo: number; periodo_nombre: string; id_docente: number | null; docente_nombre: string | null; total_estudiantes: number }
interface Matricula { id_matricula: number; id_curso: number; curso_nombre: string; id_estudiante: number; estudiante_nombre: string; activa: boolean }
interface UsuarioMin { id_usuario: number; nombre: string }

export default function Academico() {
  const qc = useQueryClient();
  const [vista, setVista] = useState<"periodos" | "cursos" | "matriculas">("cursos");
  const [cursoSel, setCursoSel] = useState("");
  const [modal, setModal] = useState<null | "periodo" | "curso" | "matricula">(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const periodos = useQuery({ queryKey: ["periodos"], queryFn: async () => (await api.get<Periodo[]>("/periodos/")).data });
  const cursos = useQuery({ queryKey: ["cursos"], queryFn: async () => (await api.get<Curso[]>("/cursos/")).data });
  const matriculas = useQuery({ queryKey: ["matriculas", cursoSel], enabled: vista === "matriculas", queryFn: async () => (await api.get<Pagina<Matricula>>("/matriculas/", { params: { curso: cursoSel, tamano: 200 } })).data.results });
  const docentes = useQuery({ queryKey: ["usuarios", "docentes"], enabled: modal === "curso", queryFn: async () => (await api.get<Pagina<UsuarioMin>>("/usuarios/", { params: { rol: "Docente", tamano: 200 } })).data.results });
  const estudiantes = useQuery({ queryKey: ["usuarios", "estudiantes"], enabled: modal === "matricula", queryFn: async () => (await api.get<Pagina<UsuarioMin>>("/usuarios/", { params: { rol: "Estudiante", estado: "ACTIVO", tamano: 200 } })).data.results });

  const refrescar = () => ["periodos", "cursos", "matriculas", "rep-opciones"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const crear = useMutation({
    mutationFn: async () => {
      if (modal === "periodo") return api.post("/periodos/", { anio: Number(form.anio), nombre: form.nombre, fecha_inicio: form.fecha_inicio, fecha_fin: form.fecha_fin, activo: true });
      if (modal === "curso") return api.post("/cursos/", { nombre: form.nombre, programa: form.programa || "Ingeniería de Sistemas", id_periodo: Number(form.id_periodo), id_docente: form.id_docente ? Number(form.id_docente) : null });
      return api.post("/matriculas/", { id_curso: Number(form.id_curso), id_estudiante: Number(form.id_estudiante), activa: true });
    },
    onSuccess: () => { toast.success("Registro creado."); refrescar(); setModal(null); },
    onError: (e) => toast.error(mensajeError(e)),
  });
  const borrar = useMutation({
    mutationFn: (url: string) => api.delete(url),
    onSuccess: () => { toast.success("Registro eliminado."); refrescar(); },
    onError: (e) => toast.error(mensajeError(e)),
  });
  const abrir = (m: "periodo" | "curso" | "matricula") => { setForm(m === "matricula" ? { id_curso: cursoSel } : {}); setModal(m); };
  const set = (k: string) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <Encabezado eyebrow="Administración" titulo="Períodos, cursos y matrículas" subtitulo="Organización académica que alimenta los filtros por año, período y curso de los reportes."
        acciones={<Boton icono={<Plus className="size-4" />} onClick={() => abrir(vista === "periodos" ? "periodo" : vista === "cursos" ? "curso" : "matricula")}>
          {vista === "periodos" ? "Nuevo período" : vista === "cursos" ? "Nuevo curso" : "Matricular estudiante"}
        </Boton>} />
      <div className="mb-5"><Pestanas valor={vista} onCambiar={setVista} opciones={[{ valor: "periodos", etiqueta: "Períodos" }, { valor: "cursos", etiqueta: "Cursos" }, { valor: "matriculas", etiqueta: "Matrículas" }]} /></div>

      {vista === "periodos" && (periodos.isLoading ? <Cargando /> : (
        <Tabla><thead><tr><th>Período</th><th>Año</th><th>Inicio</th><th>Fin</th><th></th></tr></thead>
          <tbody>{periodos.data!.map((p) => (
            <tr key={p.id_periodo}><td className="font-semibold text-tinta">{p.nombre}</td><td className="cifra">{p.anio}</td><td>{fmtFecha(p.fecha_inicio)}</td><td>{fmtFecha(p.fecha_fin)}</td>
              <td className="text-right"><Boton variante="fantasma" tamano="sm" className="text-terracota" icono={<Trash2 className="size-4" />} onClick={() => borrar.mutate(`/periodos/${p.id_periodo}/`)} aria-label="Eliminar" /></td></tr>
          ))}</tbody></Tabla>
      ))}
      {vista === "cursos" && (cursos.isLoading ? <Cargando /> : (
        <Tabla><thead><tr><th>Curso</th><th>Período</th><th>Programa</th><th>Docente</th><th className="text-right">Estudiantes</th><th></th></tr></thead>
          <tbody>{cursos.data!.map((c) => (
            <tr key={c.id_curso}><td className="font-semibold text-tinta">{c.nombre}</td><td><Insignia>{c.periodo_nombre}</Insignia></td><td>{c.programa}</td><td>{c.docente_nombre ?? "—"}</td><td className="cifra text-right">{c.total_estudiantes}</td>
              <td className="text-right"><Boton variante="fantasma" tamano="sm" className="text-terracota" icono={<Trash2 className="size-4" />} onClick={() => borrar.mutate(`/cursos/${c.id_curso}/`)} aria-label="Eliminar" /></td></tr>
          ))}</tbody></Tabla>
      ))}
      {vista === "matriculas" && (
        <>
          <Selector className="mb-4 max-w-sm" value={cursoSel} onChange={(e) => setCursoSel(e.target.value)}>
            <option value="">Todos los cursos</option>
            {cursos.data?.map((c) => <option key={c.id_curso} value={c.id_curso}>{c.nombre} · {c.periodo_nombre}</option>)}
          </Selector>
          {matriculas.isLoading ? <Cargando /> : (
            <Tabla><thead><tr><th>Estudiante</th><th>Curso</th><th>Estado</th><th></th></tr></thead>
              <tbody>{matriculas.data?.map((m) => (
                <tr key={m.id_matricula}><td className="font-semibold text-tinta">{m.estudiante_nombre}</td><td>{m.curso_nombre}</td><td>{m.activa ? <Insignia tono="exito">Activa</Insignia> : <Insignia>Inactiva</Insignia>}</td>
                  <td className="text-right"><Boton variante="fantasma" tamano="sm" className="text-terracota" icono={<Trash2 className="size-4" />} onClick={() => borrar.mutate(`/matriculas/${m.id_matricula}/`)} aria-label="Eliminar" /></td></tr>
              ))}</tbody></Tabla>
          )}
        </>
      )}

      <Modal abierto={!!modal} onCerrar={() => setModal(null)} titulo={modal === "periodo" ? "Nuevo período" : modal === "curso" ? "Nuevo curso" : "Matricular estudiante"}
        pie={<><Boton variante="secundario" onClick={() => setModal(null)}>Cancelar</Boton><Boton cargando={crear.isPending} onClick={() => crear.mutate()}>Crear</Boton></>}>
        <div className="grid gap-4 md:grid-cols-2">
          {modal === "periodo" && <>
            <Campo etiqueta="Año"><Entrada type="number" value={form.anio ?? ""} onChange={set("anio")} placeholder="2027" /></Campo>
            <Campo etiqueta="Nombre"><Entrada value={form.nombre ?? ""} onChange={set("nombre")} placeholder="2027-1" /></Campo>
            <Campo etiqueta="Inicio"><Entrada type="date" value={form.fecha_inicio ?? ""} onChange={set("fecha_inicio")} /></Campo>
            <Campo etiqueta="Fin"><Entrada type="date" value={form.fecha_fin ?? ""} onChange={set("fecha_fin")} /></Campo>
          </>}
          {modal === "curso" && <>
            <Campo etiqueta="Nombre"><Entrada value={form.nombre ?? ""} onChange={set("nombre")} placeholder="Séptimo A" /></Campo>
            <Campo etiqueta="Período"><Selector value={form.id_periodo ?? ""} onChange={set("id_periodo")}><option value="">Seleccione…</option>{periodos.data?.map((p) => <option key={p.id_periodo} value={p.id_periodo}>{p.nombre}</option>)}</Selector></Campo>
            <Campo etiqueta="Programa"><Entrada value={form.programa ?? ""} onChange={set("programa")} placeholder="Ingeniería de Sistemas" /></Campo>
            <Campo etiqueta="Docente"><Selector value={form.id_docente ?? ""} onChange={set("id_docente")}><option value="">Sin asignar</option>{docentes.data?.map((d) => <option key={d.id_usuario} value={d.id_usuario}>{d.nombre}</option>)}</Selector></Campo>
          </>}
          {modal === "matricula" && <>
            <Campo etiqueta="Curso"><Selector value={form.id_curso ?? ""} onChange={set("id_curso")}><option value="">Seleccione…</option>{cursos.data?.map((c) => <option key={c.id_curso} value={c.id_curso}>{c.nombre} · {c.periodo_nombre}</option>)}</Selector></Campo>
            <Campo etiqueta="Estudiante"><Selector value={form.id_estudiante ?? ""} onChange={set("id_estudiante")}><option value="">Seleccione…</option>{estudiantes.data?.map((u) => <option key={u.id_usuario} value={u.id_usuario}>{u.nombre}</option>)}</Selector></Campo>
          </>}
        </div>
      </Modal>
    </>
  );
}
