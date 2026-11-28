import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, guardarSesion, leerSesion } from "../api/client";
import type { Usuario } from "../api/tipos";

interface Ctx {
  usuario: Usuario | null;
  cargando: boolean;
  entrar: (correo: string, password: string) => Promise<Usuario>;
  salir: () => void;
  puede: (modulo: string, accion: string) => boolean;
  recargar: () => Promise<void>;
}

const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);
  const qc = useQueryClient();

  const recargar = useCallback(async () => {
    if (!leerSesion()) {
      setUsuario(null);
      return;
    }
    try {
      const { data } = await api.get<Usuario>("/auth/me/");
      setUsuario(data);
    } catch {
      guardarSesion(null);
      setUsuario(null);
    }
  }, []);

  useEffect(() => {
    recargar().finally(() => setCargando(false));
    const vencida = () => {
      guardarSesion(null);
      setUsuario(null);
    };
    window.addEventListener("tyt:sesion-vencida", vencida);
    return () => window.removeEventListener("tyt:sesion-vencida", vencida);
  }, [recargar]);

  const entrar = useCallback(
    async (correo: string, password: string) => {
      const { data } = await api.post("/auth/login/", { correo, password });
      guardarSesion({ access: data.access, refresh: data.refresh });
      qc.clear();
      setUsuario(data.usuario);
      return data.usuario as Usuario;
    },
    [qc],
  );

  const salir = useCallback(() => {
    guardarSesion(null);
    qc.clear();
    setUsuario(null);
  }, [qc]);

  const puede = useCallback(
    (modulo: string, accion: string) => !!usuario?.permisos.some((p) => p.startsWith(`${modulo}.${accion}:`)),
    [usuario],
  );

  const valor = useMemo(() => ({ usuario, cargando, entrar, salir, puede, recargar }), [usuario, cargando, entrar, salir, puede, recargar]);
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth fuera de AuthProvider");
  return ctx;
}
