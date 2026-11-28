const fechaHora = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });
const fechaCorta = new Intl.DateTimeFormat("es-CO", { day: "2-digit", month: "short", year: "numeric", timeZone: "America/Bogota" });

export const fmtFechaHora = (v?: string | null) => (v ? fechaHora.format(new Date(v)) : "—");
export const fmtFecha = (v?: string | null) => (v ? fechaCorta.format(new Date(v)) : "—");

export function fmtNota(v?: string | number | null) {
  if (v === null || v === undefined || v === "") return "—";
  return Number(v).toLocaleString("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function fmtPct(v?: number | null) {
  if (v === null || v === undefined) return "—";
  return `${Number(v).toLocaleString("es-CO", { maximumFractionDigits: 1 })} %`;
}

export function fmtReloj(seg: number) {
  const s = Math.max(0, Math.floor(seg));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const dos = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${dos(m)}:${dos(r)}` : `${dos(m)}:${dos(r)}`;
}

export const ESTADO_SIMULACRO: Record<string, { texto: string; tono: "neutro" | "exito" | "alerta" | "error" | "oscuro" }> = {
  BORRADOR: { texto: "Borrador", tono: "neutro" },
  PROGRAMADO: { texto: "Programado", tono: "alerta" },
  DISPONIBLE: { texto: "Disponible", tono: "exito" },
  CERRADO: { texto: "Cerrado", tono: "oscuro" },
};

export function saludo() {
  const h = Number(new Intl.DateTimeFormat("es-CO", { hour: "numeric", hour12: false, timeZone: "America/Bogota" }).format(new Date()));
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

/** Convierte una fecha ISO a valor para <input type="datetime-local"> en hora de Colombia. */
export function aInputLocal(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  const p = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d);
  return p.replace(" ", "T");
}

export function deInputLocal(v: string) {
  return v ? `${v}:00-05:00` : v;
}
