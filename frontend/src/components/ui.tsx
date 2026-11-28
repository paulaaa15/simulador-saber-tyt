import * as Dialog from "@radix-ui/react-dialog";
import { clsx } from "clsx";
import { LoaderCircle, X } from "lucide-react";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { twMerge } from "tailwind-merge";

export const cn = (...c: Parameters<typeof clsx>) => twMerge(clsx(...c));

type Variante = "primario" | "secundario" | "fantasma" | "peligro" | "oscuro";
const VARIANTES: Record<Variante, string> = {
  primario: "bg-petroleo text-white hover:bg-[#256a6b] shadow-[0_1px_0_rgba(255,255,255,.2)_inset,0_6px_16px_-6px_rgba(44,122,123,.6)]",
  secundario: "bg-white text-tinta border border-borde hover:border-pizarra/40 hover:bg-arena/60",
  fantasma: "text-pizarra hover:bg-tinta/5",
  peligro: "bg-terracota text-white hover:bg-[#9c4632]",
  oscuro: "bg-tinta text-arena hover:bg-tinta-2",
};

interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  cargando?: boolean;
  icono?: ReactNode;
  tamano?: "sm" | "md" | "lg";
}

export const Boton = forwardRef<HTMLButtonElement, BotonProps>(function Boton(
  { variante = "primario", cargando, icono, tamano = "md", className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || cargando}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-150 active:translate-y-px disabled:opacity-50 disabled:pointer-events-none cursor-pointer",
        tamano === "sm" && "h-8 px-3 text-[13px]",
        tamano === "md" && "h-10 px-4 text-sm",
        tamano === "lg" && "h-12 px-6 text-[15px]",
        VARIANTES[variante],
        className,
      )}
      {...rest}
    >
      {cargando ? <LoaderCircle className="size-4 animate-spin" /> : icono}
      {children}
    </button>
  );
});

export function Tarjeta({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-2xl bg-white border border-borde/80 shadow-[var(--shadow-capa)]", className)} {...rest}>
      {children}
    </div>
  );
}

/** Tarjeta que se inclina levemente siguiendo el mouse (efecto 3D). */
export function TarjetaTilt({ className, children, intensidad = 7 }: { className?: string; children: ReactNode; intensidad?: number }) {
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.5);
  const rx = useSpring(useTransform(y, [0, 1], [intensidad, -intensidad]), { stiffness: 220, damping: 20 });
  const ry = useSpring(useTransform(x, [0, 1], [-intensidad, intensidad]), { stiffness: 220, damping: 20 });
  const brillo = useTransform([x, y] as never, ([a, b]: number[]) => `radial-gradient(circle at ${a * 100}% ${b * 100}%, rgba(255,255,255,.55), transparent 55%)`);
  return (
    <div style={{ perspective: 900 }} className="h-full">
      <motion.div
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          x.set((e.clientX - r.left) / r.width);
          y.set((e.clientY - r.top) / r.height);
        }}
        onPointerLeave={() => {
          x.set(0.5);
          y.set(0.5);
        }}
        style={{ rotateX: rx, rotateY: ry, transformStyle: "preserve-3d" }}
        whileHover={{ y: -3 }}
        className={cn("relative h-full rounded-2xl bg-white border border-borde/80 shadow-[var(--shadow-capa)] hover:shadow-[var(--shadow-capa-alta)] transition-shadow", className)}
      >
        <motion.div aria-hidden className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 hover-brillo" style={{ background: brillo }} />
        <div style={{ transform: "translateZ(24px)" }} className="relative h-full">
          {children}
        </div>
      </motion.div>
    </div>
  );
}

export function Campo({ etiqueta, ayuda, error, children, className }: { etiqueta: string; ayuda?: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[13px] font-semibold text-pizarra">{etiqueta}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-terracota">{error}</span> : ayuda ? <span className="mt-1 block text-xs text-suave">{ayuda}</span> : null}
    </label>
  );
}

const base = "w-full rounded-xl border border-borde bg-white px-3.5 text-sm text-texto placeholder:text-suave/70 transition focus:border-petroleo focus:ring-4 focus:ring-petroleo/10 outline-none disabled:bg-arena/60";

export const Entrada = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Entrada({ className, ...p }, ref) {
  return <input ref={ref} className={cn(base, "h-10", className)} {...p} />;
});

export function Selector({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(base, "h-10 pr-8 cursor-pointer", className)} {...p}>
      {children}
    </select>
  );
}

export function AreaTexto({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(base, "py-2.5 min-h-[84px]", className)} {...p} />;
}

export function Interruptor({ activo, onChange, etiqueta }: { activo: boolean; onChange: (v: boolean) => void; etiqueta: string }) {
  return (
    <button type="button" role="switch" aria-checked={activo} onClick={() => onChange(!activo)} className="flex items-center gap-3 text-sm text-texto cursor-pointer">
      <span className={cn("relative h-6 w-11 rounded-full transition", activo ? "bg-petroleo" : "bg-arena-2")}>
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", activo ? "left-[22px]" : "left-0.5")} />
      </span>
      {etiqueta}
    </button>
  );
}

const TONOS = {
  neutro: "bg-arena-2 text-pizarra",
  exito: "bg-petroleo-claro text-petroleo",
  alerta: "bg-ambar-claro text-[#8a5c17]",
  error: "bg-terracota-claro text-terracota",
  oscuro: "bg-tinta text-arena",
};
export function Insignia({ tono = "neutro", children, className }: { tono?: keyof typeof TONOS; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", TONOS[tono], className)}>{children}</span>;
}

export function EstadoAprobado({ aprobado }: { aprobado: boolean | null | undefined }) {
  if (aprobado == null) return <Insignia>Sin nota</Insignia>;
  return aprobado ? <Insignia tono="exito">Aprobado</Insignia> : <Insignia tono="error">No aprobado</Insignia>;
}

export function Encabezado({ titulo, subtitulo, acciones, eyebrow }: { titulo: string; subtitulo?: ReactNode; acciones?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="mb-1 text-xs font-bold uppercase tracking-[0.14em] text-petroleo">{eyebrow}</p>}
        <h1 className="text-3xl font-semibold text-tinta md:text-[34px]">{titulo}</h1>
        {subtitulo && <p className="mt-1.5 max-w-2xl text-[15px] text-suave">{subtitulo}</p>}
      </div>
      {acciones && <div className="flex flex-wrap gap-2">{acciones}</div>}
    </div>
  );
}

export function Indicador({ etiqueta, valor, detalle, tono = "tinta", icono }: { etiqueta: string; valor: ReactNode; detalle?: ReactNode; tono?: "tinta" | "petroleo" | "ambar" | "terracota"; icono?: ReactNode }) {
  const color = { tinta: "text-tinta", petroleo: "text-petroleo", ambar: "text-ambar", terracota: "text-terracota" }[tono];
  return (
    <TarjetaTilt intensidad={5}>
      <div className="p-5">
        <div className="flex items-center justify-between text-[13px] font-semibold text-suave">
          {etiqueta}
          {icono && <span className={cn("rounded-lg bg-arena p-1.5", color)}>{icono}</span>}
        </div>
        <div className={cn("cifra mt-2 text-[30px] font-semibold leading-none", color)}>{valor ?? "—"}</div>
        {detalle && <div className="mt-2 text-xs text-suave">{detalle}</div>}
      </div>
    </TarjetaTilt>
  );
}

export function Vacio({ titulo, texto, accion, icono }: { titulo: string; texto?: string; accion?: ReactNode; icono?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-borde bg-white/50 px-6 py-14 text-center">
      {icono && <div className="mb-3 rounded-2xl bg-arena p-3 text-pizarra">{icono}</div>}
      <p className="titulo text-lg font-semibold text-tinta">{titulo}</p>
      {texto && <p className="mt-1 max-w-md text-sm text-suave">{texto}</p>}
      {accion && <div className="mt-4">{accion}</div>}
    </div>
  );
}

export function Esqueleto({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-arena-2/80", className)} />;
}

export function Cargando({ filas = 3 }: { filas?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: filas }).map((_, i) => (
        <Esqueleto key={i} className="h-20" />
      ))}
    </div>
  );
}

export function ErrorCaja({ mensaje, reintentar }: { mensaje: string; reintentar?: () => void }) {
  return (
    <div className="rounded-2xl border border-terracota/30 bg-terracota-claro/60 p-5 text-sm text-terracota">
      <p className="font-semibold">No se pudo cargar la información</p>
      <p className="mt-1">{mensaje}</p>
      {reintentar && (
        <Boton variante="secundario" tamano="sm" className="mt-3" onClick={reintentar}>
          Reintentar
        </Boton>
      )}
    </div>
  );
}

export function Modal({ abierto, onCerrar, titulo, descripcion, children, ancho = "max-w-lg", pie }: {
  abierto: boolean; onCerrar: () => void; titulo: string; descripcion?: string; children: ReactNode; ancho?: string; pie?: ReactNode;
}) {
  return (
    <Dialog.Root open={abierto} onOpenChange={(v) => !v && onCerrar()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-tinta/40 backdrop-blur-[2px] data-[state=open]:animate-[aparecer_.15s_ease-out]" />
        <Dialog.Content
          className={cn(
            "fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl bg-white shadow-[var(--shadow-capa-alta)] data-[state=open]:animate-[emerger_.18s_ease-out]",
            ancho,
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-borde px-6 py-4">
            <div>
              <Dialog.Title className="titulo text-xl font-semibold text-tinta">{titulo}</Dialog.Title>
              {descripcion ? <Dialog.Description className="mt-0.5 text-sm text-suave">{descripcion}</Dialog.Description> : <Dialog.Description className="sr-only">{titulo}</Dialog.Description>}
            </div>
            <Dialog.Close className="rounded-lg p-1.5 text-suave hover:bg-arena cursor-pointer" aria-label="Cerrar">
              <X className="size-5" />
            </Dialog.Close>
          </div>
          <div className="overflow-y-auto px-6 py-5">{children}</div>
          {pie && <div className="flex justify-end gap-2 border-t border-borde bg-arena/40 px-6 py-3.5 rounded-b-2xl">{pie}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Confirmar({ abierto, onCerrar, titulo, texto, onConfirmar, cargando, peligro, textoBoton = "Confirmar" }: {
  abierto: boolean; onCerrar: () => void; titulo: string; texto: ReactNode; onConfirmar: () => void; cargando?: boolean; peligro?: boolean; textoBoton?: string;
}) {
  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo={titulo} ancho="max-w-md"
      pie={<>
        <Boton variante="secundario" onClick={onCerrar}>Cancelar</Boton>
        <Boton variante={peligro ? "peligro" : "primario"} cargando={cargando} onClick={onConfirmar}>{textoBoton}</Boton>
      </>}
    >
      <div className="text-sm text-texto">{texto}</div>
    </Modal>
  );
}

export function Tabla({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto rounded-2xl border border-borde/80 bg-white shadow-[var(--shadow-capa)]", className)}>
      <table className="w-full text-left text-sm [&_th]:bg-arena/70 [&_th]:px-4 [&_th]:py-3 [&_th]:text-xs [&_th]:font-bold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-pizarra [&_td]:px-4 [&_td]:py-3 [&_td]:border-t [&_td]:border-borde/70 [&_tbody_tr:hover]:bg-arena/40">
        {children}
      </table>
    </div>
  );
}

export function Paginador({ pagina, paginas, total, onCambiar }: { pagina: number; paginas: number; total: number; onCambiar: (p: number) => void }) {
  if (paginas <= 1) return <p className="mt-3 text-xs text-suave">{total} registro(s)</p>;
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="text-suave">
        Página <b className="cifra text-tinta">{pagina}</b> de <span className="cifra">{paginas}</span> · {total} registros
      </span>
      <div className="flex gap-2">
        <Boton variante="secundario" tamano="sm" disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)}>Anterior</Boton>
        <Boton variante="secundario" tamano="sm" disabled={pagina >= paginas} onClick={() => onCambiar(pagina + 1)}>Siguiente</Boton>
      </div>
    </div>
  );
}

export function Pestanas<T extends string>({ opciones, valor, onCambiar }: { opciones: { valor: T; etiqueta: string }[]; valor: T; onCambiar: (v: T) => void }) {
  return (
    <div role="tablist" className="inline-flex flex-wrap gap-1 rounded-xl bg-arena-2/70 p-1">
      {opciones.map((o) => (
        <button key={o.valor} role="tab" aria-selected={valor === o.valor} onClick={() => onCambiar(o.valor)}
          className={cn("relative rounded-lg px-3.5 py-1.5 text-sm font-semibold transition cursor-pointer", valor === o.valor ? "text-tinta" : "text-suave hover:text-tinta")}>
          {valor === o.valor && <motion.span layoutId="pestana" className="absolute inset-0 rounded-lg bg-white shadow-sm" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
          <span className="relative">{o.etiqueta}</span>
        </button>
      ))}
    </div>
  );
}
