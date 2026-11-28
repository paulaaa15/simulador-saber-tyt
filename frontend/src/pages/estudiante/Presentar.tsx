import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, Check, CircleAlert, Flag, LoaderCircle, Timer, WifiOff } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { api, mensajeError } from "../../api/client";
import type { IntentoDetalle } from "../../api/tipos";
import { Marca } from "../../components/Layout";
import { Boton, Cargando, cn, ErrorCaja, Insignia, Modal } from "../../components/ui";
import { fmtReloj } from "../../lib/formato";

type Guardado = "ok" | "guardando" | "error";

export default function Presentar() {
  const { id } = useParams();
  const navegar = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["intento", id],
    queryFn: async () => (await api.get<IntentoDetalle>(`/intentos/${id}/`)).data,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });

  const [actual, setActual] = useState(0);
  const [elecciones, setElecciones] = useState<Record<number, number | null>>({});
  const [marcadas, setMarcadas] = useState<Record<number, boolean>>({});
  const [guardado, setGuardado] = useState<Guardado>("ok");
  const [enLinea, setEnLinea] = useState(navigator.onLine);
  const [confirmar, setConfirmar] = useState(false);
  const [finalizando, setFinalizando] = useState(false);
  const limite = useRef<number>(0); // hora local en que se acaba el tiempo
  const [restante, setRestante] = useState(0);
  useEffect(() => {
    const d = q.data;
    if (!d) return;
    if (d.estado !== "EN_CURSO") {
      navegar(`/resultados/${d.id_intento}`, { replace: true });
      return;
    }
    setElecciones(Object.fromEntries(d.preguntas.map((p) => [p.id_pregunta, p.id_opcion_seleccionada])));
    setMarcadas(Object.fromEntries(d.preguntas.map((p) => [p.id_pregunta, p.marcada_para_revision])));
    limite.current = Date.now() + d.segundos_restantes * 1000;
    setRestante(d.segundos_restantes);
    const primeraSinResponder = d.preguntas.findIndex((p) => !p.id_opcion_seleccionada);
    setActual(primeraSinResponder >= 0 ? primeraSinResponder : 0);
  }, [q.data, navegar]);

  useEffect(() => {
    const on = () => setEnLinea(true);
    const off = () => setEnLinea(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const finalizar = useCallback(
    async (porTiempo = false) => {
      if (finalizando) return;
      setFinalizando(true);
      try {
        await api.post(`/intentos/${id}/finalizar/`);
        qc.invalidateQueries({ queryKey: ["simulacros"] });
        qc.invalidateQueries({ queryKey: ["mis-resultados"] });
        if (porTiempo) toast.info("Se acabó el tiempo. Su intento fue calificado con las respuestas guardadas.");
        navegar(`/resultados/${id}`, { replace: true });
      } catch (e) {
        toast.error(mensajeError(e));
        setFinalizando(false);
      }
    },
    [finalizando, id, navegar, qc],
  );

  // Temporizador (se sincroniza con el servidor en cada respuesta)
  useEffect(() => {
    if (!q.data || q.data.estado !== "EN_CURSO") return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((limite.current - Date.now()) / 1000));
      setRestante(s);
      if (s <= 0) {
        clearInterval(t);
        finalizar(true);
      }
    }, 500);
    return () => clearInterval(t);
  }, [q.data, finalizar]);

  const preguntas = q.data?.preguntas ?? [];
  const p = preguntas[actual];
  const respondidas = useMemo(() => Object.values(elecciones).filter(Boolean).length, [elecciones]);

  async function enviar(cuerpo: Record<string, unknown>, revertir: () => void) {
    setGuardado("guardando");
    try {
      const { data } = await api.post(`/intentos/${id}/responder/`, cuerpo);
      limite.current = Date.now() + data.segundos_restantes * 1000;
      setGuardado("ok");
    } catch (e) {
      revertir();
      setGuardado("error");
      const msg = mensajeError(e);
      toast.error(msg);
      if (msg.includes("tiempo") || msg.includes("finalizado")) navegar(`/resultados/${id}`, { replace: true });
    }
  }

  function elegir(idOpcion: number) {
    if (!p) return;
    const anterior = elecciones[p.id_pregunta] ?? null;
    const nueva = anterior === idOpcion ? null : idOpcion;
    setElecciones((e) => ({ ...e, [p.id_pregunta]: nueva }));
    enviar({ id_pregunta: p.id_pregunta, id_opcion: nueva }, () => setElecciones((e) => ({ ...e, [p.id_pregunta]: anterior })));
  }

  function alternarMarca() {
    if (!p) return;
    const v = !marcadas[p.id_pregunta];
    setMarcadas((m) => ({ ...m, [p.id_pregunta]: v }));
    enviar({ id_pregunta: p.id_pregunta, marcada_para_revision: v }, () => setMarcadas((m) => ({ ...m, [p.id_pregunta]: !v })));
  }

  // Atajos de teclado: A–D o 1–4 para responder, flechas para navegar
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (!p || confirmar || (e.target as HTMLElement).tagName === "INPUT") return;
      const k = e.key.toLowerCase();
      const idx = "abcd".indexOf(k) >= 0 ? "abcd".indexOf(k) : "1234".indexOf(k);
      if (idx >= 0 && p.opciones[idx]) elegir(p.opciones[idx].id_opcion);
      if (e.key === "ArrowRight") setActual((a) => Math.min(preguntas.length - 1, a + 1));
      if (e.key === "ArrowLeft") setActual((a) => Math.max(0, a - 1));
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  if (q.isLoading) return <div className="fondo-papel min-h-dvh p-10"><Cargando filas={4} /></div>;
  if (q.isError) return (
    <div className="fondo-papel min-h-dvh p-10">
      <ErrorCaja mensaje={mensajeError(q.error)} />
      <Link to="/simulacros" className="mt-4 inline-block text-sm font-semibold text-petroleo">Volver a simulacros</Link>
    </div>
  );
  if (!q.data || !p) return null;

  const total = preguntas.length;
  const urgente = restante <= 60;
  const aviso = restante <= 300;
  const sinResponder = preguntas.filter((x) => !elecciones[x.id_pregunta]);
  const marcadasLista = preguntas.filter((x) => marcadas[x.id_pregunta]);

  return (
    <div className="fondo-papel min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-borde bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1200px] items-center gap-4 px-4 py-3 md:px-6">
          <div className="hidden sm:block"><Marca /></div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-tinta">{q.data.cuestionario.nombre}</p>
            <div className="mt-1.5 flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-arena-2">
                <motion.div className="h-full rounded-full bg-petroleo" animate={{ width: `${(respondidas / total) * 100}%` }} />
              </div>
              <span className="cifra text-xs text-suave">{respondidas}/{total}</span>
            </div>
          </div>
          <div className="hidden items-center gap-1.5 text-xs text-suave md:flex" aria-live="polite">
            {!enLinea ? <><WifiOff className="size-3.5 text-terracota" /> Sin conexión</> :
              guardado === "guardando" ? <><LoaderCircle className="size-3.5 animate-spin" /> Guardando…</> :
              guardado === "error" ? <><CircleAlert className="size-3.5 text-terracota" /> No guardado</> :
              <><Check className="size-3.5 text-petroleo" /> Guardado</>}
          </div>
          <motion.div
            role="timer" aria-label={`Tiempo restante ${fmtReloj(restante)}`}
            animate={urgente ? { scale: [1, 1.05, 1] } : { scale: 1 }} transition={urgente ? { repeat: Infinity, duration: 1 } : {}}
            className={cn("cifra flex items-center gap-2 rounded-xl px-3.5 py-2 text-lg font-semibold transition-colors",
              urgente ? "bg-terracota text-white" : aviso ? "bg-ambar text-white" : "bg-tinta text-arena")}>
            <Timer className="size-4" /> {fmtReloj(restante)}
          </motion.div>
          <Boton variante="secundario" onClick={() => setConfirmar(true)} icono={<Flag className="size-4" />} className="hidden sm:inline-flex">Finalizar</Boton>
        </div>
        {!enLinea && <div className="bg-terracota px-4 py-1.5 text-center text-xs font-semibold text-white">Perdió la conexión. Sus respuestas no se guardarán hasta que vuelva el internet; el tiempo sigue corriendo.</div>}
      </header>

      <div className="mx-auto grid max-w-[1200px] gap-6 px-4 py-6 md:px-6 lg:grid-cols-[1fr_290px] lg:py-8">
        <main>
          <AnimatePresence mode="wait">
            <motion.article key={p.id_pregunta} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.18 }}
              className="rounded-3xl border border-borde/80 bg-white p-6 shadow-[var(--shadow-capa)] md:p-9">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="cifra text-sm font-semibold text-suave">Pregunta {actual + 1} de {total}</span>
                  <Insignia>{p.categoria}</Insignia>
                  {p.tipo === "VERDADERO_FALSO" && <Insignia tono="alerta">Verdadero o falso</Insignia>}
                </div>
                <button onClick={alternarMarca} className={cn("flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold transition cursor-pointer",
                  marcadas[p.id_pregunta] ? "bg-ambar-claro text-[#8a5c17]" : "text-suave hover:bg-arena")}>
                  {marcadas[p.id_pregunta] ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
                  {marcadas[p.id_pregunta] ? "Marcada para revisar" : "Marcar para revisar"}
                </button>
              </div>

              {p.texto_base && (
                <blockquote className="mt-6 rounded-2xl border-l-4 border-petroleo bg-arena/60 px-5 py-4 text-[15px] leading-relaxed text-texto">{p.texto_base}</blockquote>
              )}
              <h2 className="mt-6 text-[22px] font-medium leading-snug text-tinta md:text-[25px]">{p.enunciado}</h2>

              <div className="mt-7 grid gap-3" role="radiogroup" aria-label="Opciones de respuesta">
                {p.opciones.map((o) => {
                  const sel = elecciones[p.id_pregunta] === o.id_opcion;
                  return (
                    <motion.button key={o.id_opcion} role="radio" aria-checked={sel} whileTap={{ scale: 0.99 }} onClick={() => elegir(o.id_opcion)}
                      className={cn("group flex items-center gap-4 rounded-2xl border-2 px-4 py-3.5 text-left transition cursor-pointer",
                        sel ? "border-petroleo bg-petroleo-claro/70 shadow-[0_8px_20px_-12px_rgba(44,122,123,.7)]" : "border-borde bg-white hover:border-pizarra/30 hover:bg-arena/40")}>
                      <span className={cn("cifra grid size-9 shrink-0 place-items-center rounded-xl text-sm font-bold transition",
                        sel ? "bg-petroleo text-white" : "bg-arena text-pizarra group-hover:bg-arena-2")}>{o.letra}</span>
                      <span className="text-[15px] text-texto">{o.texto}</span>
                      {sel && <Check className="ml-auto size-5 shrink-0 text-petroleo" />}
                    </motion.button>
                  );
                })}
              </div>
              <p className="mt-4 text-xs text-suave">Atajos: teclas A–D para responder, ← → para moverse. Toque de nuevo una opción para borrarla.</p>
            </motion.article>
          </AnimatePresence>

          <div className="mt-5 flex items-center justify-between gap-3">
            <Boton variante="secundario" disabled={actual === 0} onClick={() => setActual(actual - 1)} icono={<ArrowLeft className="size-4" />}>Anterior</Boton>
            {actual < total - 1 ? (
              <Boton variante="oscuro" onClick={() => setActual(actual + 1)}>Siguiente <ArrowRight className="size-4" /></Boton>
            ) : (
              <Boton onClick={() => setConfirmar(true)} icono={<Flag className="size-4" />}>Revisar y finalizar</Boton>
            )}
          </div>
        </main>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-3xl border border-borde/80 bg-white p-5 shadow-[var(--shadow-capa)]">
            <p className="titulo text-lg font-semibold text-tinta">Navegación</p>
            <div className="mt-4 grid grid-cols-6 gap-2 lg:grid-cols-5">
              {preguntas.map((x, i) => {
                const r = !!elecciones[x.id_pregunta];
                const m = marcadas[x.id_pregunta];
                return (
                  <button key={x.id_pregunta} onClick={() => setActual(i)} aria-label={`Ir a la pregunta ${i + 1}`}
                    className={cn("cifra relative aspect-square rounded-xl text-sm font-semibold transition cursor-pointer",
                      i === actual && "ring-2 ring-tinta ring-offset-2",
                      r ? "bg-petroleo text-white" : "bg-arena text-pizarra hover:bg-arena-2")}>
                    {i + 1}
                    {m && <span className="absolute -right-1 -top-1 size-3 rounded-full border-2 border-white bg-ambar" />}
                  </button>
                );
              })}
            </div>
            <ul className="mt-5 space-y-1.5 text-xs text-suave">
              <li className="flex items-center gap-2"><span className="size-3 rounded bg-petroleo" /> Respondida</li>
              <li className="flex items-center gap-2"><span className="size-3 rounded bg-arena-2" /> Sin responder</li>
              <li className="flex items-center gap-2"><span className="size-3 rounded-full bg-ambar" /> Marcada para revisar</li>
            </ul>
            <Boton className="mt-5 w-full" onClick={() => setConfirmar(true)} icono={<Flag className="size-4" />}>Finalizar intento</Boton>
          </div>
        </aside>
      </div>

      <Modal abierto={confirmar} onCerrar={() => setConfirmar(false)} titulo="¿Finalizar el intento?"
        descripcion="Después de finalizar no podrá cambiar sus respuestas."
        pie={<>
          <Boton variante="secundario" onClick={() => setConfirmar(false)}>Seguir respondiendo</Boton>
          <Boton cargando={finalizando} onClick={() => finalizar()} icono={<Flag className="size-4" />}>Finalizar y calificar</Boton>
        </>}>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-petroleo-claro p-3"><p className="cifra text-2xl font-semibold text-petroleo">{respondidas}</p><p className="text-xs text-suave">respondidas</p></div>
          <div className="rounded-xl bg-arena p-3"><p className="cifra text-2xl font-semibold text-tinta">{sinResponder.length}</p><p className="text-xs text-suave">sin responder</p></div>
          <div className="rounded-xl bg-ambar-claro p-3"><p className="cifra text-2xl font-semibold text-ambar">{marcadasLista.length}</p><p className="text-xs text-suave">marcadas</p></div>
        </div>
        {sinResponder.length > 0 && (
          <div className="mt-4">
            <p className="text-sm font-semibold text-terracota">Le faltan estas preguntas (cuentan como incorrectas):</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {sinResponder.map((x) => (
                <button key={x.id_pregunta} onClick={() => { setActual(preguntas.indexOf(x)); setConfirmar(false); }}
                  className="cifra rounded-lg bg-arena px-2.5 py-1 text-sm font-semibold text-tinta hover:bg-arena-2 cursor-pointer">{preguntas.indexOf(x) + 1}</button>
              ))}
            </div>
          </div>
        )}
        <p className="mt-4 text-sm text-suave">Tiempo restante: <b className="cifra text-tinta">{fmtReloj(restante)}</b></p>
      </Modal>
    </div>
  );
}
