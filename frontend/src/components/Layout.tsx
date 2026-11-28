import { AnimatePresence, motion } from "motion/react";
import {
  BookOpenCheck, ChartColumn, ClipboardList, FileSpreadsheet, History, LayoutDashboard, LibraryBig, LogOut, Menu,
  Settings, ShieldCheck, SquareArrowOutUpRight, Users, X, Braces, Database,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { cn } from "./ui";

interface Item {
  a: string;
  texto: string;
  icono: ReactNode;
  visible: boolean;
}

export function Marca({ claro = false }: { claro?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 64 64" className="size-9 shrink-0" aria-hidden>
        <rect width="64" height="64" rx="14" fill={claro ? "#F5F1EA" : "#1B2A41"} />
        <path d="M18 44 32 16l14 28" fill="none" stroke={claro ? "#1B2A41" : "#F5F1EA"} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="32" cy="38" r="5" fill="#2C7A7B" />
      </svg>
      <div className="leading-tight">
        <p className={cn("titulo text-[17px] font-semibold", claro ? "text-arena" : "text-tinta")}>Saber TyT</p>
        <p className={cn("text-[11px] font-medium tracking-wide", claro ? "text-arena/60" : "text-suave")}>Simulador · UniPutumayo</p>
      </div>
    </div>
  );
}

function Navegacion({ onNavegar }: { onNavegar?: () => void }) {
  const { usuario, puede, salir } = useAuth();
  if (!usuario) return null;
  const estudiante = usuario.rol === "Estudiante";
  const items: Item[] = [
    { a: "/inicio", texto: "Inicio", icono: <LayoutDashboard />, visible: true },
    { a: "/simulacros", texto: estudiante ? "Presentar simulacro" : "Simulacros", icono: <BookOpenCheck />, visible: true },
    { a: "/historial", texto: "Mis resultados", icono: <History />, visible: estudiante },
    { a: "/preguntas", texto: "Banco de preguntas", icono: <LibraryBig />, visible: puede("banco", "ver") },
    { a: "/importar", texto: "Importar desde Excel", icono: <FileSpreadsheet />, visible: puede("importar", "importar") },
    { a: "/reportes", texto: "Consultas y reportes", icono: <ChartColumn />, visible: puede("reportes", "ver") },
    { a: "/usuarios", texto: "Usuarios", icono: <Users />, visible: puede("usuarios", "ver") },
    { a: "/academico", texto: "Períodos y cursos", icono: <ClipboardList />, visible: puede("academico", "crear") },
    { a: "/roles", texto: "Roles y permisos", icono: <ShieldCheck />, visible: puede("roles", "ver") },
    { a: "/configuracion", texto: "Configuración", icono: <Settings />, visible: puede("config", "editar") },
  ];
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pt-6 pb-7">
        <Marca claro />
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Principal">
        {items.filter((i) => i.visible).map((i) => (
          <NavLink key={i.a} to={i.a} onClick={onNavegar}
            className={({ isActive }) => cn(
              "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium transition [&_svg]:size-[18px]",
              isActive ? "bg-white/10 text-white" : "text-arena/70 hover:bg-white/5 hover:text-white",
            )}>
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="nav-activo" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-petroleo" />}
                {i.icono}
                {i.texto}
              </>
            )}
          </NavLink>
        ))}
        {!estudiante && (
          <div className="mt-5 border-t border-white/10 pt-4">
            <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-arena/40">Herramientas</p>
            <a href="/api/docs/" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] text-arena/70 hover:bg-white/5 hover:text-white [&_svg]:size-[18px]">
              <Braces /> API (Swagger) <SquareArrowOutUpRight className="ml-auto !size-3.5 opacity-50" />
            </a>
            {usuario.rol === "Administrador" && (
              <a href="/admin/" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] text-arena/70 hover:bg-white/5 hover:text-white [&_svg]:size-[18px]">
                <Database /> Admin de Django <SquareArrowOutUpRight className="ml-auto !size-3.5 opacity-50" />
              </a>
            )}
          </div>
        )}
      </nav>
      <div className="m-3 rounded-2xl bg-white/5 p-3">
        <NavLink to="/perfil" onClick={onNavegar} className="flex items-center gap-3 rounded-xl p-1 hover:bg-white/5">
          <span className="grid size-10 place-items-center rounded-full bg-petroleo text-sm font-bold text-white">{usuario.iniciales}</span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-semibold text-white">{usuario.nombre}</span>
            <span className="block text-xs text-arena/60">{usuario.rol}</span>
          </span>
        </NavLink>
        <button onClick={salir} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-2 text-sm text-arena/70 hover:bg-white/5 hover:text-white cursor-pointer">
          <LogOut className="size-4" /> Cerrar sesión
        </button>
      </div>
    </div>
  );
}

export default function Layout() {
  const [abierto, setAbierto] = useState(false);
  const { pathname } = useLocation();
  return (
    <div className="fondo-papel min-h-dvh lg:pl-[264px]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] bg-tinta lg:block">
        <Navegacion />
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-borde bg-arena/90 px-4 py-3 backdrop-blur lg:hidden">
        <Marca />
        <button onClick={() => setAbierto(true)} className="rounded-lg p-2 text-tinta hover:bg-tinta/5" aria-label="Abrir menú">
          <Menu />
        </button>
      </header>
      <AnimatePresence>
        {abierto && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-tinta/40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAbierto(false)} />
            <motion.aside className="fixed inset-y-0 left-0 z-50 w-[280px] bg-tinta lg:hidden" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: "spring", damping: 30, stiffness: 300 }}>
              <button onClick={() => setAbierto(false)} className="absolute right-3 top-5 rounded-lg p-1.5 text-arena/70 hover:text-white" aria-label="Cerrar menú">
                <X />
              </button>
              <Navegacion onNavegar={() => setAbierto(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className="mx-auto max-w-[1240px] px-4 py-7 md:px-8 md:py-10">
        <motion.div key={pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
          <Outlet />
        </motion.div>
      </main>
    </div>
  );
}
