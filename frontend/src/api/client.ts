import axios, { AxiosError } from "axios";

const CLAVE = "tyt_sesion";

export type Sesion = { access: string; refresh: string };

export function leerSesion(): Sesion | null {
  try {
    const raw = localStorage.getItem(CLAVE);
    return raw ? (JSON.parse(raw) as Sesion) : null;
  } catch {
    return null;
  }
}

export function guardarSesion(s: Sesion | null) {
  try {
    if (s) localStorage.setItem(CLAVE, JSON.stringify(s));
    else localStorage.removeItem(CLAVE);
  } catch {}
}

export const api = axios.create({ baseURL: "/api" });

api.interceptors.request.use((config) => {
  const s = leerSesion();
  if (s?.access) config.headers.Authorization = `Bearer ${s.access}`;
  return config;
});

let renovando: Promise<string | null> | null = null;

async function renovar(): Promise<string | null> {
  const s = leerSesion();
  if (!s?.refresh) return null;
  try {
    const { data } = await axios.post("/api/auth/refresh/", { refresh: s.refresh });
    guardarSesion({ access: data.access, refresh: data.refresh ?? s.refresh });
    return data.access;
  } catch {
    guardarSesion(null);
    return null;
  }
}

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as (typeof error.config & { _reintento?: boolean }) | undefined;
    if (error.response?.status === 401 && original && !original._reintento && !original.url?.includes("/auth/")) {
      original._reintento = true;
      renovando ??= renovar().finally(() => (renovando = null));
      const nuevo = await renovando;
      if (nuevo) {
        original.headers.Authorization = `Bearer ${nuevo}`;
        return api(original);
      }
      window.dispatchEvent(new Event("tyt:sesion-vencida"));
    }
    return Promise.reject(error);
  },
);

/** Convierte cualquier error de la API en un mensaje legible. */
export function mensajeError(e: unknown): string {
  const err = e as AxiosError<Record<string, unknown>>;
  if (!err?.response) return "No hay conexión con el servidor. Revise su internet e intente de nuevo.";
  const data = err.response.data;
  if (data && typeof data === "object") {
    if (typeof data.detail === "string") return data.detail;
    const partes: string[] = [];
    for (const [campo, valor] of Object.entries(data)) {
      const texto = Array.isArray(valor) ? valor.join(" ") : typeof valor === "string" ? valor : JSON.stringify(valor);
      partes.push(campo === "non_field_errors" || campo === "detail" ? texto : `${campo}: ${texto}`);
    }
    if (partes.length) return partes.join(" · ");
  }
  return `Error ${err.response.status}`;
}

export async function descargar(url: string, params: Record<string, unknown>) {
  const r = await api.get(url, { params, responseType: "blob" });
  const disp = (r.headers["content-disposition"] as string | undefined) ?? "";
  const nombre = /filename="?([^"]+)"?/.exec(disp)?.[1] ?? "reporte.xlsx";
  const href = URL.createObjectURL(r.data as Blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
  return nombre;
}
