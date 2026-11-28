import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Search, UserCheck, UserX } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, mensajeError } from "../../api/client";
import type { Pagina, Rol } from "../../api/tipos";
import { Boton, Campo, Cargando, Encabezado, Entrada, ErrorCaja, Insignia, Modal, Paginador, Selector, Tabla, Tarjeta } from "../../components/ui";
import { fmtFechaHora } from "../../lib/formato";

interface UsuarioAdmin {
  id_usuario?: number; nombre: string; correo: string; codigo: string; rol: Rol; estado: "ACTIVO" | "INACTIVO"; password?: string;
  perfil?: { telefono: string | null; programa: string | null } | null; last_login?: string | null;
}

const nuevo = (): UsuarioAdmin => ({ nombre: "", correo: "", codigo: "", rol: "Estudiante", estado: "ACTIVO", password: "", perfil: { telefono: "", programa: "Ingeniería de Sistemas" } });

export default function Usuarios() {
  const qc = useQueryClient();
  const [f, setF] = useState({ rol: "", estado: "", q: "", page: 1 });
  const [texto, setTexto] = useState("");
  const [editar, setEditar] = useState<UsuarioAdmin | null>(null);
  useEffect(() => { const t = setTimeout(() => setF((x) => ({ ...x, q: texto, page: 1 })), 300); return () => clearTimeout(t); }, [texto]);
  const q = useQuery({ queryKey: ["usuarios", f], queryFn: async () => (await api.get<Pagina<UsuarioAdmin>>("/usuarios/", { params: f })).data, placeholderData: keepPreviousData });

  const guardar = useMutation({
    mutationFn: (u: UsuarioAdmin) => {
      const cuerpo = { ...u };
      if (!cuerpo.password) delete cuerpo.password;
      return u.id_usuario ? api.patch(`/usuarios/${u.id_usuario}/`, cuerpo) : api.post("/usuarios/", cuerpo);
    },
    onSuccess: () => { toast.success("Usuario guardado."); qc.invalidateQueries({ queryKey: ["usuarios"] }); setEditar(null); },
    onError: (e) => toast.error(mensajeError(e)),
  });
  const estado = useMutation({
    mutationFn: (u: UsuarioAdmin) => api.patch(`/usuarios/${u.id_usuario}/`, { estado: u.estado === "ACTIVO" ? "INACTIVO" : "ACTIVO" }),
    onSuccess: () => { toast.success("Estado actualizado."); qc.invalidateQueries({ queryKey: ["usuarios"] }); },
    onError: (e) => toast.error(mensajeError(e)),
  });
  const set = (c: Partial<UsuarioAdmin>) => editar && setEditar({ ...editar, ...c });

  return (
    <>
      <Encabezado eyebrow="Administración" titulo="Usuarios" subtitulo="Cree cuentas, asigne roles y desactive el acceso sin borrar el historial."
        acciones={<Boton icono={<Plus className="size-4" />} onClick={() => setEditar(nuevo())}>Nuevo usuario</Boton>} />
      <Tarjeta className="mb-5 grid gap-3 p-4 md:grid-cols-[1fr_200px_180px]">
        <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-suave" /><Entrada className="pl-9" placeholder="Nombre, correo o código…" value={texto} onChange={(e) => setTexto(e.target.value)} /></div>
        <Selector value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value, page: 1 })}><option value="">Todos los roles</option><option>Administrador</option><option>Docente</option><option>Estudiante</option></Selector>
        <Selector value={f.estado} onChange={(e) => setF({ ...f, estado: e.target.value, page: 1 })}><option value="">Todos</option><option value="ACTIVO">Activos</option><option value="INACTIVO">Inactivos</option></Selector>
      </Tarjeta>
      {q.isLoading ? <Cargando /> : q.isError ? <ErrorCaja mensaje={mensajeError(q.error)} /> : (
        <>
          <Tabla>
            <thead><tr><th>Nombre</th><th>Código</th><th>Rol</th><th>Estado</th><th>Último acceso</th><th></th></tr></thead>
            <tbody>
              {q.data!.results.map((u) => (
                <tr key={u.id_usuario}>
                  <td><p className="font-semibold text-tinta">{u.nombre}</p><p className="text-xs text-suave">{u.correo}</p></td>
                  <td className="cifra">{u.codigo}</td>
                  <td><Insignia tono={u.rol === "Administrador" ? "oscuro" : u.rol === "Docente" ? "alerta" : "neutro"}>{u.rol}</Insignia></td>
                  <td>{u.estado === "ACTIVO" ? <Insignia tono="exito">Activo</Insignia> : <Insignia tono="error">Inactivo</Insignia>}</td>
                  <td className="text-suave">{fmtFechaHora(u.last_login)}</td>
                  <td className="whitespace-nowrap text-right">
                    <Boton variante="fantasma" tamano="sm" icono={<Pencil className="size-4" />} onClick={() => setEditar({ ...u, password: "" })}>Editar</Boton>
                    <Boton variante="fantasma" tamano="sm" icono={u.estado === "ACTIVO" ? <UserX className="size-4" /> : <UserCheck className="size-4" />} onClick={() => estado.mutate(u)}>
                      {u.estado === "ACTIVO" ? "Desactivar" : "Activar"}
                    </Boton>
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
          <Paginador pagina={f.page} paginas={Math.max(1, Math.ceil(q.data!.count / 10))} total={q.data!.count} onCambiar={(page) => setF({ ...f, page })} />
        </>
      )}
      <Modal abierto={!!editar} onCerrar={() => setEditar(null)} titulo={editar?.id_usuario ? "Editar usuario" : "Nuevo usuario"}
        pie={<><Boton variante="secundario" onClick={() => setEditar(null)}>Cancelar</Boton><Boton cargando={guardar.isPending} onClick={() => editar && guardar.mutate(editar)}>Guardar</Boton></>}>
        {editar && (
          <div className="grid gap-4 md:grid-cols-2">
            <Campo etiqueta="Nombre completo" className="md:col-span-2"><Entrada value={editar.nombre} onChange={(e) => set({ nombre: e.target.value })} /></Campo>
            <Campo etiqueta="Correo institucional"><Entrada type="email" value={editar.correo} onChange={(e) => set({ correo: e.target.value })} /></Campo>
            <Campo etiqueta="Código institucional"><Entrada value={editar.codigo} onChange={(e) => set({ codigo: e.target.value })} /></Campo>
            <Campo etiqueta="Rol"><Selector value={editar.rol} onChange={(e) => set({ rol: e.target.value as Rol })}><option>Administrador</option><option>Docente</option><option>Estudiante</option></Selector></Campo>
            <Campo etiqueta="Estado"><Selector value={editar.estado} onChange={(e) => set({ estado: e.target.value as UsuarioAdmin["estado"] })}><option value="ACTIVO">Activo</option><option value="INACTIVO">Inactivo</option></Selector></Campo>
            <Campo etiqueta={editar.id_usuario ? "Nueva contraseña (opcional)" : "Contraseña"} ayuda="Mínimo 6 caracteres. Se guarda cifrada.">
              <Entrada type="password" value={editar.password ?? ""} onChange={(e) => set({ password: e.target.value })} />
            </Campo>
            <Campo etiqueta="Programa"><Entrada value={editar.perfil?.programa ?? ""} onChange={(e) => set({ perfil: { telefono: editar.perfil?.telefono ?? "", programa: e.target.value } })} /></Campo>
          </div>
        )}
      </Modal>
    </>
  );
}
