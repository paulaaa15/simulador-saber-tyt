import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import Layout from "./components/Layout";
import { Cargando, Vacio } from "./components/ui";
import Login from "./pages/Login";

const InicioEstudiante = lazy(() => import("./pages/estudiante/Inicio"));
const SimulacrosEstudiante = lazy(() => import("./pages/estudiante/Simulacros"));
const Presentar = lazy(() => import("./pages/estudiante/Presentar"));
const ResultadoDetalle = lazy(() => import("./pages/estudiante/Resultado"));
const Historial = lazy(() => import("./pages/estudiante/Historial"));
const Panel = lazy(() => import("./pages/docente/Panel"));
const SimulacrosGestion = lazy(() => import("./pages/docente/Simulacros"));
const Preguntas = lazy(() => import("./pages/docente/Preguntas"));
const Importar = lazy(() => import("./pages/docente/Importar"));
const Reportes = lazy(() => import("./pages/docente/Reportes"));
const Usuarios = lazy(() => import("./pages/admin/Usuarios"));
const Roles = lazy(() => import("./pages/admin/Roles"));
const Academico = lazy(() => import("./pages/admin/Academico"));
const Configuracion = lazy(() => import("./pages/admin/Configuracion"));
const Perfil = lazy(() => import("./pages/Perfil"));

function Privada({ children }: { children: ReactNode }) {
  const { usuario, cargando } = useAuth();
  const loc = useLocation();
  if (cargando) return <div className="p-10"><Cargando /></div>;
  if (!usuario) return <Navigate to="/login" replace state={{ desde: loc.pathname }} />;
  return <>{children}</>;
}

function ConPermiso({ modulo, accion, children }: { modulo: string; accion: string; children: ReactNode }) {
  const { puede } = useAuth();
  if (!puede(modulo, accion))
    return <Vacio titulo="Acceso no autorizado" texto="Su rol no tiene permiso para ver esta sección. Si cree que es un error, comuníquese con el administrador." />;
  return <>{children}</>;
}

function SegunRol({ estudiante, otros }: { estudiante: ReactNode; otros: ReactNode }) {
  const { usuario } = useAuth();
  return <>{usuario?.rol === "Estudiante" ? estudiante : otros}</>;
}

export default function App() {
  return (
    <Suspense fallback={<div className="p-10"><Cargando /></div>}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/intento/:id" element={<Privada><Presentar /></Privada>} />
        <Route element={<Privada><Layout /></Privada>}>
          <Route index element={<Navigate to="/inicio" replace />} />
          <Route path="/inicio" element={<SegunRol estudiante={<InicioEstudiante />} otros={<Panel />} />} />
          <Route path="/simulacros" element={<SegunRol estudiante={<SimulacrosEstudiante />} otros={<SimulacrosGestion />} />} />
          <Route path="/resultados/:id" element={<ResultadoDetalle />} />
          <Route path="/historial" element={<Historial />} />
          <Route path="/preguntas" element={<ConPermiso modulo="banco" accion="ver"><Preguntas /></ConPermiso>} />
          <Route path="/importar" element={<ConPermiso modulo="importar" accion="importar"><Importar /></ConPermiso>} />
          <Route path="/reportes" element={<ConPermiso modulo="reportes" accion="ver"><Reportes /></ConPermiso>} />
          <Route path="/usuarios" element={<ConPermiso modulo="usuarios" accion="ver"><Usuarios /></ConPermiso>} />
          <Route path="/roles" element={<ConPermiso modulo="roles" accion="ver"><Roles /></ConPermiso>} />
          <Route path="/academico" element={<ConPermiso modulo="academico" accion="crear"><Academico /></ConPermiso>} />
          <Route path="/configuracion" element={<ConPermiso modulo="config" accion="editar"><Configuracion /></ConPermiso>} />
          <Route path="/perfil" element={<Perfil />} />
          <Route path="*" element={<Vacio titulo="Página no encontrada" texto="La dirección no existe. Use el menú para continuar." />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
