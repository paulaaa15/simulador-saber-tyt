import { motion } from "motion/react";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { lazy, Suspense, useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { mensajeError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Marca } from "../components/Layout";
import { Boton, Campo, Entrada } from "../components/ui";

const Escena3D = lazy(() => import("../components/Escena3D"));

const DEMO = [
  { rol: "Administrador", correo: "admin@uniputumayo.edu.co", clave: "Admin123*" },
  { rol: "Docente", correo: "docente@uniputumayo.edu.co", clave: "Docente123*" },
  { rol: "Estudiante", correo: "estudiante@uniputumayo.edu.co", clave: "Estudiante123*" },
];

export default function Login() {
  const { usuario, entrar } = useAuth();
  const navegar = useNavigate();
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [ver, setVer] = useState(false);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  if (usuario) return <Navigate to="/inicio" replace />;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!correo.trim() || !clave) {
      setError("Escriba su correo institucional y su contraseña.");
      return;
    }
    setEnviando(true);
    try {
      await entrar(correo.trim(), clave);
      navegar("/inicio", { replace: true });
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-tinta lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,rgba(44,122,123,.35),transparent_55%),radial-gradient(ellipse_at_80%_90%,rgba(201,138,43,.18),transparent_50%)]" />
        <Suspense fallback={null}>
          <Escena3D className="absolute inset-0" posicion={[0.5, 0.9, 0]} escala={0.82} />
        </Suspense>
        <div className="relative z-10 flex h-full flex-col justify-between p-12 pointer-events-none">
          <Marca claro />
          <div className="-mx-12 -mb-12 bg-gradient-to-t from-tinta via-tinta/90 to-transparent px-12 pb-12 pt-24">
          <div className="max-w-md">
            <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="text-[44px] font-semibold leading-[1.05] text-arena">
              Practica hoy.<br />
              <span className="italic text-[#9fd0cf]">Llega seguro</span> a la prueba.
            </motion.h1>
            <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="mt-4 text-[15px] leading-relaxed text-arena/70">
              Simulacros tipo Saber TyT con temporizador, calificación inmediata y seguimiento de tu progreso por eje temático.
            </motion.p>
          </div>
          <p className="mt-10 text-xs text-arena/40">Institución Universitaria del Putumayo · Ingeniería de Sistemas</p>
          </div>
        </div>
      </section>
      <section className="fondo-papel flex items-center justify-center px-5 py-12">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-[400px]">
          <div className="mb-8 lg:hidden"><Marca /></div>
          <img src="/logo.jpg" alt="Institución Universitaria del Putumayo" className="mb-8 h-11 w-auto mix-blend-multiply" />
          <h2 className="text-[30px] font-semibold text-tinta">Iniciar sesión</h2>
          <p className="mt-1 text-[15px] text-suave">Ingrese con su correo institucional.</p>

          <form onSubmit={enviar} className="mt-7 space-y-4" noValidate>
            <Campo etiqueta="Correo institucional">
              <Entrada type="email" autoComplete="username" placeholder="nombre@uniputumayo.edu.co" value={correo} onChange={(e) => setCorreo(e.target.value)} autoFocus />
            </Campo>
            <Campo etiqueta="Contraseña">
              <div className="relative">
                <Entrada type={ver ? "text" : "password"} autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} className="pr-11" />
                <button type="button" onClick={() => setVer(!ver)} aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-suave hover:text-tinta cursor-pointer">
                  {ver ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </Campo>
            {error && (
              <motion.p role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl bg-terracota-claro px-3.5 py-2.5 text-sm text-terracota">
                {error}
              </motion.p>
            )}
            <Boton type="submit" tamano="lg" className="w-full" disabled={enviando} icono={enviando ? <LoaderCircle className="size-4 animate-spin" /> : undefined}>
              {enviando ? "Verificando…" : <>Entrar <ArrowRight className="size-4" /></>}
            </Boton>
          </form>

          <div className="mt-8 rounded-2xl border border-borde bg-white/70 p-4">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-suave">Cuentas de prueba</p>
            <div className="mt-2.5 grid gap-1.5">
              {DEMO.map((d) => (
                <button key={d.rol} type="button" onClick={() => { setCorreo(d.correo); setClave(d.clave); setError(""); }}
                  className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[13px] hover:bg-arena cursor-pointer">
                  <span className="font-semibold text-tinta">{d.rol}</span>
                  <span className="text-suave">{d.correo}</span>
                </button>
              ))}
            </div>
          </div>
        </motion.div>
      </section>
    </div>
  );
}
