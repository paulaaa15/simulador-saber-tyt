import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, mensajeError } from "../../api/client";
import { Boton, Campo, Cargando, Encabezado, Entrada, Tarjeta } from "../../components/ui";

type Config = { nombre_sistema: string; institucion: string; zona_horaria: string; correo_contacto: string | null; telefono_ayuda: string | null };

export default function Configuracion() {
  const q = useQuery({ queryKey: ["configuracion"], queryFn: async () => (await api.get<Config>("/configuracion/")).data });
  const [c, setC] = useState<Config | null>(null);
  useEffect(() => { if (q.data) setC(q.data); }, [q.data]);
  const guardar = useMutation({
    mutationFn: () => api.patch("/configuracion/", c),
    onSuccess: () => toast.success("Configuración guardada."),
    onError: (e) => toast.error(mensajeError(e)),
  });
  if (!c) return <Cargando />;
  const set = (k: keyof Config) => (e: { target: { value: string } }) => setC({ ...c, [k]: e.target.value });
  return (
    <>
      <Encabezado eyebrow="Administración" titulo="Configuración general" subtitulo="Datos de la institución que se muestran en el sistema." />
      <Tarjeta className="max-w-2xl p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <Campo etiqueta="Nombre del sistema"><Entrada value={c.nombre_sistema} onChange={set("nombre_sistema")} /></Campo>
          <Campo etiqueta="Zona horaria"><Entrada value={c.zona_horaria} onChange={set("zona_horaria")} /></Campo>
          <Campo etiqueta="Institución" className="md:col-span-2"><Entrada value={c.institucion} onChange={set("institucion")} /></Campo>
          <Campo etiqueta="Correo de contacto"><Entrada type="email" value={c.correo_contacto ?? ""} onChange={set("correo_contacto")} /></Campo>
          <Campo etiqueta="Teléfono de ayuda"><Entrada value={c.telefono_ayuda ?? ""} onChange={set("telefono_ayuda")} /></Campo>
        </div>
        <div className="mt-6 flex justify-end"><Boton cargando={guardar.isPending} onClick={() => guardar.mutate()}>Guardar cambios</Boton></div>
      </Tarjeta>
    </>
  );
}
