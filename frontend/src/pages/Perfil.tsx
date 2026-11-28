import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { api, mensajeError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Boton, Campo, Encabezado, Entrada, Insignia, Tarjeta } from "../components/ui";
import { fmtFechaHora } from "../lib/formato";

export default function Perfil() {
  const { usuario, recargar } = useAuth();
  const [tel, setTel] = useState(usuario?.perfil?.telefono ?? "");
  const [prog, setProg] = useState(usuario?.perfil?.programa ?? "");
  const [clave, setClave] = useState({ actual: "", nueva: "", repetir: "" });
  const perfil = useMutation({
    mutationFn: () => api.patch("/auth/me/", { perfil: { telefono: tel, programa: prog } }),
    onSuccess: () => { toast.success("Perfil actualizado."); recargar(); },
    onError: (e) => toast.error(mensajeError(e)),
  });
  const cambiar = useMutation({
    mutationFn: () => {
      if (clave.nueva !== clave.repetir) throw new Error("La confirmación no coincide con la nueva contraseña.");
      return api.post("/auth/cambiar-clave/", { actual: clave.actual, nueva: clave.nueva });
    },
    onSuccess: () => { toast.success("Contraseña cambiada."); setClave({ actual: "", nueva: "", repetir: "" }); },
    onError: (e) => toast.error(e instanceof Error && !("response" in e) ? e.message : mensajeError(e)),
  });
  if (!usuario) return null;
  return (
    <>
      <Encabezado eyebrow="Mi cuenta" titulo="Perfil" />
      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <Tarjeta className="p-6 text-center">
          <div className="mx-auto grid size-24 place-items-center rounded-full bg-tinta text-3xl font-semibold text-arena titulo">{usuario.iniciales}</div>
          <h2 className="mt-4 text-xl font-semibold text-tinta">{usuario.nombre}</h2>
          <p className="text-sm text-suave">{usuario.correo}</p>
          <div className="mt-3 flex justify-center gap-2"><Insignia tono="oscuro">{usuario.rol}</Insignia><Insignia className="cifra">{usuario.codigo}</Insignia></div>
          <p className="mt-4 text-xs text-suave">Último acceso: {fmtFechaHora(usuario.last_login)}</p>
        </Tarjeta>
        <div className="space-y-6">
          <Tarjeta className="p-6">
            <h3 className="text-lg font-semibold text-tinta">Datos de contacto</h3>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Campo etiqueta="Teléfono"><Entrada value={tel} onChange={(e) => setTel(e.target.value)} /></Campo>
              <Campo etiqueta="Programa"><Entrada value={prog} onChange={(e) => setProg(e.target.value)} /></Campo>
            </div>
            <div className="mt-4 flex justify-end"><Boton cargando={perfil.isPending} onClick={() => perfil.mutate()}>Guardar</Boton></div>
          </Tarjeta>
          <Tarjeta className="p-6">
            <h3 className="text-lg font-semibold text-tinta">Cambiar contraseña</h3>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <Campo etiqueta="Actual"><Entrada type="password" value={clave.actual} onChange={(e) => setClave({ ...clave, actual: e.target.value })} /></Campo>
              <Campo etiqueta="Nueva"><Entrada type="password" value={clave.nueva} onChange={(e) => setClave({ ...clave, nueva: e.target.value })} /></Campo>
              <Campo etiqueta="Repetir nueva"><Entrada type="password" value={clave.repetir} onChange={(e) => setClave({ ...clave, repetir: e.target.value })} /></Campo>
            </div>
            <div className="mt-4 flex justify-end"><Boton variante="oscuro" cargando={cambiar.isPending} onClick={() => cambiar.mutate()}>Cambiar contraseña</Boton></div>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
