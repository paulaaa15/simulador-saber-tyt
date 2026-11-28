export type Rol = "Administrador" | "Docente" | "Estudiante";

export interface Usuario {
  id_usuario: number;
  nombre: string;
  correo: string;
  codigo: string;
  rol: Rol;
  estado: "ACTIVO" | "INACTIVO";
  iniciales: string;
  permisos: string[];
  perfil?: { telefono: string | null; programa: string | null; foto_ruta: string | null } | null;
  last_login: string | null;
}

export interface Pagina<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface Simulacro {
  id_cuestionario: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  fecha_apertura: string;
  fecha_cierre: string;
  tiempo_limite_minutos: number;
  intentos_permitidos: number;
  calificacion_maxima: string;
  calificacion_aprobacion: string;
  mezclar_preguntas: boolean;
  mezclar_respuestas: boolean;
  permitir_revision: boolean;
  estado: "BORRADOR" | "PROGRAMADO" | "DISPONIBLE" | "CERRADO";
  id_docente: number;
  docente_nombre: string;
  total_preguntas: number;
  puntaje_total: string | null;
  total_intentos: number;
  abierto: boolean;
  intentos_usados: number | null;
  intento_en_curso: number | null;
  mejor_nota: string | null;
}

export interface OpcionPresentar {
  id_opcion: number;
  letra: string;
  texto: string;
}

export interface PreguntaIntento {
  numero: number;
  id_pregunta: number;
  categoria: string;
  tipo: "MULTIPLE" | "VERDADERO_FALSO";
  texto_base: string | null;
  enunciado: string;
  id_opcion_seleccionada: number | null;
  marcada_para_revision: boolean;
  opciones: OpcionPresentar[];
  es_correcta?: boolean | null;
  id_opcion_correcta?: number | null;
  retroalimentacion?: string | null;
  puntaje_obtenido?: string;
}

export interface IntentoDetalle {
  id_intento: number;
  cuestionario: {
    id_cuestionario: number;
    codigo: string;
    nombre: string;
    tiempo_limite_minutos: number;
    calificacion_maxima: string;
    calificacion_aprobacion: string;
    permitir_revision: boolean;
  };
  estudiante: string;
  curso: string | null;
  numero_intento: number;
  estado: "EN_CURSO" | "FINALIZADO" | "CERRADO_POR_TIEMPO";
  fecha_inicio: string;
  fecha_fin: string | null;
  fecha_limite: string;
  segundos_restantes: number;
  puntaje_obtenido: string;
  puntaje_total_posible: string;
  calificacion: string | null;
  nota_sobre_5: string | null;
  aprobado: boolean | null;
  resumen: { total: number; respondidas: number; sin_responder: number; marcadas: number; aciertos?: number; errores?: number };
  por_eje: { eje: string; preguntas: number; aciertos: number; porcentaje: number }[];
  preguntas: PreguntaIntento[];
}

export interface Resultado {
  id_intento: number;
  estudiante: string;
  codigo_estudiante: string | null;
  cuestionario: string;
  codigo_cuestionario: string;
  curso: string | null;
  periodo: string | null;
  numero_intento: number;
  fecha_inicio: string;
  fecha_fin: string | null;
  estado: string;
  calificacion: string | null;
  nota_sobre_5: string | null;
  aprobado: boolean | null;
}

export interface Categoria {
  id_categoria: number;
  nombre: string;
  descripcion: string | null;
  estado: "ACTIVA" | "INACTIVA";
  total_preguntas: number;
}

export interface Opcion {
  id_opcion?: number;
  letra: string;
  texto_opcion: string;
  es_correcta: boolean;
}

export interface Pregunta {
  id_pregunta: number;
  id_categoria: number;
  categoria_nombre: string;
  tipo: "MULTIPLE" | "VERDADERO_FALSO";
  competencia: string | null;
  texto_base: string | null;
  enunciado: string;
  retroalimentacion: string | null;
  puntaje: string;
  estado: "ACTIVA" | "INACTIVA";
  opciones: Opcion[];
  creador_nombre: string;
  creado_en: string;
  tiene_respuestas: boolean;
  usada_en: string[];
}

export interface Indicadores {
  estudiantes: number;
  intentos_finalizados: number;
  intentos_en_curso: number;
  promedio: number | null;
  nota_minima: number | null;
  nota_maxima: number | null;
  aprobados: number;
  no_aprobados: number;
  porcentaje_aprobacion: number | null;
  preguntas_presentadas: number;
  respuestas_registradas: number;
  aciertos: number;
  porcentaje_aciertos: number | null;
}

export interface FilaReporte {
  id_intento: number;
  anio: number | null;
  periodo: string | null;
  curso: string;
  estudiante: string;
  codigo_estudiante: string | null;
  simulacro: string;
  codigo_simulacro: string;
  numero_intento: number;
  fecha: string;
  nota: number | null;
  aprobado: boolean | null;
  estado: string;
}

export interface Consolidado {
  filtros: Record<string, string | number>;
  indicadores: Indicadores;
  total: number;
  pagina: number;
  paginas: number;
  resultados: FilaReporte[];
}

export interface OpcionesFiltros {
  anios: number[];
  periodos: { id: number; nombre: string; anio: number }[];
  cursos: { id: number; nombre: string; periodo: string }[];
  ejes: { id: number; nombre: string }[];
  estudiantes: { id: number; nombre: string; codigo: string | null }[];
  simulacros: { id: number; codigo: string; nombre: string }[];
}
