import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, mensajeError } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { Boton, Cargando, cn, Encabezado, Insignia, Tabla } from "../../components/ui";

interface Permiso { id_permiso: number; modulo: string; accion: string; alcance: string }
interface RolApi { id_rol: number; nombre: string; descripcion: string; permisos: Permiso[]; total_usuarios: number }

const ALCANCE: Record<string, string> = { TODOS: "Todos", A_SU_CARGO: "A su cargo", PROPIOS: "Propios" };

export default function Roles() {
  const { puede, recargar } = useAuth();
  const qc = useQueryClient();
  const roles = useQuery({ queryKey: ["roles"], queryFn: async () => (await api.get<RolApi[]>("/roles/")).data });
  const permisos = useQuery({ queryKey: ["permisos"], queryFn: async () => (await api.get<Permiso[]>("/permisos/")).data });
  const [mapa, setMapa] = useState<Record<number, number[]>>({});
  useEffect(() => { if (roles.data) setMapa(Object.fromEntries(roles.data.map((r) => [r.id_rol, r.permisos.map((p) => p.id_permiso)]))); }, [roles.data]);
  const guardar = useMutation({
    mutationFn: (r: RolApi) => api.put(`/roles/${r.id_rol}/permisos/`, { permisos: mapa[r.id_rol] }),
    onSuccess: (_, r) => { toast.success(`Permisos de ${r.nombre} guardados.`); qc.invalidateQueries({ queryKey: ["roles"] }); recargar(); },
    onError: (e) => toast.error(mensajeError(e)),
  });
  const editable = puede("roles", "editar");
  if (roles.isLoading || permisos.isLoading) return <Cargando filas={5} />;
  const alternar = (rol: number, p: number) => setMapa((m) => ({ ...m, [rol]: m[rol].includes(p) ? m[rol].filter((x) => x !== p) : [...m[rol], p] }));

  return (
    <>
      <Encabezado eyebrow="Administración" titulo="Roles y permisos" subtitulo="Cada permiso es módulo + acción + alcance (todos, a su cargo o propios). La API los valida en el servidor en cada solicitud." />
      <Tabla>
        <thead>
          <tr>
            <th>Módulo · acción</th><th>Alcance</th>
            {roles.data!.map((r) => (
              <th key={r.id_rol} className="text-center">
                {r.nombre}<p className="font-normal normal-case tracking-normal text-suave">{r.total_usuarios} usuarios</p>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {permisos.data!.map((p) => (
            <tr key={p.id_permiso}>
              <td><span className="font-semibold text-tinta">{p.modulo}</span> · {p.accion}</td>
              <td><Insignia>{ALCANCE[p.alcance]}</Insignia></td>
              {roles.data!.map((r) => {
                const activo = mapa[r.id_rol]?.includes(p.id_permiso);
                return (
                  <td key={r.id_rol} className="text-center">
                    <button disabled={!editable} onClick={() => alternar(r.id_rol, p.id_permiso)} aria-label={`${activo ? "Quitar" : "Dar"} ${p.modulo}.${p.accion} a ${r.nombre}`}
                      className={cn("inline-grid size-7 place-items-center rounded-lg border transition cursor-pointer disabled:cursor-default", activo ? "border-petroleo bg-petroleo text-white" : "border-borde bg-white hover:border-pizarra/40")}>
                      {activo && <Check className="size-4" />}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </Tabla>
      {editable && (
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {roles.data!.map((r) => <Boton key={r.id_rol} variante="secundario" cargando={guardar.isPending && guardar.variables?.id_rol === r.id_rol} onClick={() => guardar.mutate(r)}>Guardar {r.nombre}</Boton>)}
        </div>
      )}
    </>
  );
}
