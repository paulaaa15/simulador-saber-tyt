import { useMutation, useQuery } from "@tanstack/react-query";
import { BookOpenCheck, CalendarClock, ListChecks, Play, RotateCcw, Timer, Trophy } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api, mensajeError } from "../../api/client";
import type { IntentoDetalle, Pagina, Simulacro } from "../../api/tipos";
import { Boton, Cargando, Encabezado, ErrorCaja, Insignia, Modal, TarjetaTilt, Vacio } from "../../components/ui";
import { fmtFecha, fmtNota } from "../../lib/formato";

export function useSimulacrosEstudiante() {
  return useQuery({
    queryKey: ["simulacros", "estudiante"],
    queryFn: async () => (await api.get<Pagina<Simulacro>>("/simulacros/", { params: { tamano: 100 } })).data.results,
  });
}

export function TarjetaSimulacro({ s, onIniciar }: { s: Simulacro; onIniciar: (s: Simulacro) => void }) {
  const usados = s.intentos_usados ?? 0;
  const restantes = s.intentos_permitidos - usados;
  const enCurso = !!s.intento_en_curso;
  return (
    <TarjetaTilt>
      <div className="flex h-full flex-col p-6">
        <div className="flex items-start justify-between gap-3">
          <Insignia tono="oscuro" className="cifra">{s.codigo}</Insignia>
          {enCurso ? <Insignia tono="alerta">En curso</Insignia> : restantes > 0 ? <Insignia tono="exito">Disponible</Insignia> : <Insignia>Sin intentos</Insignia>}
        </div>
        <h3 className="mt-4 text-[21px] font-semibold leading-snug text-tinta">{s.nombre}</h3>
        {s.descripcion && <p className="mt-1.5 text-sm leading-relaxed text-suave">{s.descripcion}</p>}
        <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
          {[
            { i: <ListChecks className="size-4" />, v: s.total_preguntas, e: "preguntas" },
            { i: <Timer className="size-4" />, v: `${s.tiempo_limite_minutos}′`, e: "minutos" },
            { i: <RotateCcw className="size-4" />, v: `${usados}/${s.intentos_permitidos}`, e: "intentos" },
          ].map((d) => (
            <div key={d.e} className="rounded-xl bg-arena/70 px-2 py-2.5">
              <dd className="cifra flex items-center justify-center gap-1.5 text-[15px] font-semibold text-tinta">{d.i}{d.v}</dd>
              <dt className="text-[11px] text-suave">{d.e}</dt>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex items-center justify-between text-xs text-suave">
          <span className="flex items-center gap-1.5"><CalendarClock className="size-3.5" /> Cierra el {fmtFecha(s.fecha_cierre)}</span>
          {s.mejor_nota && <span className="flex items-center gap-1.5 font-semibold text-petroleo"><Trophy className="size-3.5" /> Mejor: <span className="cifra">{fmtNota(s.mejor_nota)}</span></span>}
        </div>
        <div className="mt-auto pt-5">
          <Boton className="w-full" variante={enCurso ? "oscuro" : "primario"} disabled={!enCurso && restantes <= 0} onClick={() => onIniciar(s)} icono={<Play className="size-4" />}>
            {enCurso ? "Continuar intento" : restantes > 0 ? "Presentar simulacro" : "Ya usó todos los intentos"}
          </Boton>
        </div>
      </div>
    </TarjetaTilt>
  );
}

export function useIniciar() {
  const navegar = useNavigate();
  const [elegido, setElegido] = useState<Simulacro | null>(null);
  const mut = useMutation({
    mutationFn: async (s: Simulacro) => (await api.post<IntentoDetalle>("/intentos/", { id_cuestionario: s.id_cuestionario })).data,
    onSuccess: (i) => navegar(`/intento/${i.id_intento}`),
    onError: (e) => toast.error(mensajeError(e)),
  });
  const iniciar = (s: Simulacro) => (s.intento_en_curso ? navegar(`/intento/${s.intento_en_curso}`) : setElegido(s));
  const modal = (
    <Modal abierto={!!elegido} onCerrar={() => setElegido(null)} titulo="Antes de empezar" descripcion={elegido?.nombre}
      pie={<>
        <Boton variante="secundario" onClick={() => setElegido(null)}>Todavía no</Boton>
        <Boton cargando={mut.isPending} onClick={() => elegido && mut.mutate(elegido)} icono={<Play className="size-4" />}>Empezar ahora</Boton>
      </>}>
      {elegido && (
        <ul className="space-y-3 text-sm text-texto">
          <li className="flex gap-3"><Timer className="mt-0.5 size-4 shrink-0 text-petroleo" /> Tendrá <b>{elegido.tiempo_limite_minutos} minutos</b>. El tiempo corre en el servidor aunque cierre la página; al terminar, el intento se califica solo.</li>
          <li className="flex gap-3"><ListChecks className="mt-0.5 size-4 shrink-0 text-petroleo" /> Son <b>{elegido.total_preguntas} preguntas</b>. Cada respuesta se guarda al instante y puede cambiarla mientras haya tiempo.</li>
          <li className="flex gap-3"><Trophy className="mt-0.5 size-4 shrink-0 text-petroleo" /> Aprueba con <b className="cifra">{fmtNota(elegido.calificacion_aprobacion)}</b> de <span className="cifra">{fmtNota(elegido.calificacion_maxima)}</span>.</li>
          <li className="flex gap-3"><RotateCcw className="mt-0.5 size-4 shrink-0 text-petroleo" /> Este será su intento {(elegido.intentos_usados ?? 0) + 1} de {elegido.intentos_permitidos}.</li>
        </ul>
      )}
    </Modal>
  );
  return { iniciar, modal };
}

export default function SimulacrosEstudiante() {
  const q = useSimulacrosEstudiante();
  const { iniciar, modal } = useIniciar();
  return (
    <>
      <Encabezado eyebrow="Simulacros" titulo="Presentar un simulacro" subtitulo="Elija un simulacro abierto. Lea con calma: puede marcar preguntas para revisarlas antes de finalizar." />
      {q.isLoading ? <Cargando /> : q.isError ? <ErrorCaja mensaje={mensajeError(q.error)} reintentar={() => q.refetch()} /> : !q.data?.length ? (
        <Vacio icono={<BookOpenCheck />} titulo="No hay simulacros abiertos" texto="Cuando su docente publique uno, aparecerá aquí." />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {q.data.map((s) => <TarjetaSimulacro key={s.id_cuestionario} s={s} onIniciar={iniciar} />)}
        </div>
      )}
      {modal}
    </>
  );
}
