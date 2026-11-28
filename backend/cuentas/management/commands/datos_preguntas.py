# Banco de preguntas de prueba (contenido original y ficticio, estilo Saber TyT).
# Formato: (categoría, competencia, tipo, texto_base, enunciado, opciones, letra_correcta, retroalimentación)

M = "MULTIPLE"
VF = "VERDADERO_FALSO"
V_F = ["Verdadero", "Falso"]

PREGUNTAS = [
    # preguntas_ejemplo.xlsx
    ("Razonamiento cuantitativo", "Porcentajes", M, None, "¿Cuál es el 25 % de 240?", ["50", "60", "70", "80"], "B", "240 × 0,25 = 60."),
    ("Razonamiento cuantitativo", "Proporcionalidad", M, None, "Si un tren recorre 180 km en 3 horas, ¿cuál es su velocidad media?", ["45 km/h", "50 km/h", "60 km/h", "75 km/h"], "C", "180 ÷ 3 = 60 km/h."),
    ("Razonamiento cuantitativo", "Patrones numéricos", M, None, "¿Cuál es el siguiente número de la serie 2, 6, 18, 54, ...?", ["108", "162", "216", "72"], "B", "Cada término se multiplica por 3: 54 × 3 = 162."),
    ("Razonamiento cuantitativo", "Álgebra", M, None, "Si 5x − 7 = 18, ¿cuánto vale x?", ["3", "4", "5", "6"], "C", "5x = 25, entonces x = 5."),
    ("Razonamiento cuantitativo", "Geometría", M, None, "¿Cuál es el área de un rectángulo de 8 m de largo por 5 m de ancho?", ["13 m²", "26 m²", "40 m²", "45 m²"], "C", "Área = largo × ancho = 40 m²."),
    ("Lectura crítica", "Comprensión textual", M, None, "En un texto, la tesis es:", ["Un ejemplo ilustrativo", "La idea central que el autor defiende", "El título del texto", "La conclusión de un párrafo secundario"], "B", "La tesis es la postura principal que el autor sostiene."),
    ("Lectura crítica", "Vocabulario", M, None, "¿Cuál es un sinónimo de «efímero»?", ["Duradero", "Pasajero", "Antiguo", "Valioso"], "B", "Efímero significa que dura poco."),
    ("Lectura crítica", "Tipología textual", VF, None, "Una noticia y una columna de opinión cumplen exactamente el mismo propósito comunicativo.", V_F, "B", "La noticia informa; la columna argumenta una opinión."),
    ("Competencias ciudadanas", "Participación", M, None, "¿Cuál de estos es un mecanismo de participación ciudadana en Colombia?", ["El voto", "El préstamo bancario", "El contrato laboral", "El arriendo"], "A", "El voto es un mecanismo de participación (art. 103 de la Constitución)."),
    ("Competencias ciudadanas", "Constitución", VF, None, "La Constitución Política de 1991 define a Colombia como un Estado social de derecho.", V_F, "A", "Así lo establece el artículo 1."),
    ("Inglés", "Gramática", M, None, "Choose the correct option: She ___ to the university every day.", ["go", "goes", "going", "gone"], "B", "Tercera persona del singular en presente simple: goes."),
    ("Inglés", "Vocabulario", M, None, "What is the meaning of «deadline»?", ["Fecha límite", "Línea muerta", "Reunión", "Descanso"], "A", "Deadline = fecha límite."),
    ("Genérica TyT", "Desarrollo de software", M, None, "¿Qué método HTTP se usa normalmente para crear un recurso en una API REST?", ["GET", "POST", "DELETE", "HEAD"], "B", "POST crea recursos; GET los consulta."),
    ("Genérica TyT", "Bases de datos", M, None, "¿Qué significa la sigla SQL?", ["Simple Query Link", "Structured Query Language", "System Quality Logic", "Sequential Query List"], "B", "SQL = Structured Query Language."),
    ("Genérica TyT", "Bases de datos", VF, None, "Una clave primaria puede repetirse en dos filas de la misma tabla.", V_F, "B", "La clave primaria identifica cada fila de forma única."),
    # Razonamiento cuantitativo
    ("Razonamiento cuantitativo", "Estadística", M, None, "Las notas de un estudiante son 3,0; 4,0 y 5,0. ¿Cuál es su promedio?", ["3,5", "4,0", "4,5", "12,0"], "B", "(3 + 4 + 5) ÷ 3 = 4,0."),
    ("Razonamiento cuantitativo", "Porcentajes", M, None, "Un artículo de $80.000 tiene un descuento del 15 %. ¿Cuánto se paga?", ["$65.000", "$68.000", "$12.000", "$72.000"], "B", "Descuento: $12.000. Precio final: $68.000."),
    ("Razonamiento cuantitativo", "Probabilidad", M, None, "Al lanzar un dado de seis caras, ¿cuál es la probabilidad de obtener un número par?", ["1/6", "1/3", "1/2", "2/3"], "C", "Hay 3 pares de 6 resultados posibles."),
    ("Razonamiento cuantitativo", "Proporcionalidad", M, None, "Si 4 trabajadores construyen un muro en 6 días, ¿cuántos días tardarían 8 trabajadores al mismo ritmo?", ["3", "4", "12", "2"], "A", "Proporcionalidad inversa: 4 × 6 = 8 × 3."),
    ("Razonamiento cuantitativo", "Interpretación de datos", M,
     "En una encuesta a 200 estudiantes, 90 prefieren clases presenciales, 70 virtuales y el resto mixtas.",
     "¿Qué porcentaje prefiere clases mixtas?", ["20 %", "25 %", "35 %", "40 %"], "A", "200 − 90 − 70 = 40; 40 ÷ 200 = 20 %."),
    # Lectura crítica
    ("Lectura crítica", "Inferencia", M,
     "«En Mocoa, la siembra comunitaria de árboles nativos en las riberas redujo la erosión durante la temporada de lluvias. Los líderes atribuyen el resultado a la constancia de las familias que cuidaron las plántulas.»",
     "Según el texto, ¿a qué se atribuye la reducción de la erosión?", ["A la llegada de maquinaria", "Al cuidado constante de las familias", "A la ausencia de lluvias", "A una ley nacional"], "B", "El texto lo atribuye a la constancia de las familias."),
    ("Lectura crítica", "Argumentación", M, None, "¿Cuál enunciado es un argumento y no solo una opinión?", ["El café es delicioso", "Deberían ampliar la biblioteca porque las salas permanecen llenas", "Me gusta estudiar de noche", "Los lunes son aburridos"], "B", "Presenta una afirmación sustentada en una razón."),
    ("Lectura crítica", "Conectores", M, None, "En «Estudió mucho; sin embargo, no aprobó», el conector «sin embargo» expresa:", ["Causa", "Contraste", "Consecuencia", "Adición"], "B", "«Sin embargo» introduce una idea opuesta a la esperada."),
    ("Lectura crítica", "Intención comunicativa", VF, None, "Un manual de instrucciones tiene como propósito principal convencer al lector de una opinión.", V_F, "B", "Su propósito es orientar en la realización de un procedimiento."),
    # Competencias ciudadanas
    ("Competencias ciudadanas", "Constitución", M, None, "¿Qué acción constitucional protege de forma rápida los derechos fundamentales?", ["Acción de tutela", "Acción popular", "Derecho de petición", "Referendo"], "A", "La tutela (art. 86) protege derechos fundamentales."),
    ("Competencias ciudadanas", "Convivencia", M, None, "Dos vecinos discuten por el ruido. ¿Qué alternativa favorece la convivencia?", ["Ignorar el problema", "Dialogar y acordar horarios", "Subir más el volumen", "Publicar quejas anónimas"], "B", "El diálogo y los acuerdos resuelven conflictos de forma pacífica."),
    ("Competencias ciudadanas", "Ramas del poder", M, None, "¿Qué rama del poder público expide las leyes en Colombia?", ["Ejecutiva", "Judicial", "Legislativa", "Electoral"], "C", "El Congreso de la República (rama legislativa) hace las leyes."),
    ("Competencias ciudadanas", "Participación", VF, None, "La consulta popular es un mecanismo de participación ciudadana.", V_F, "A", "Está en el artículo 103 de la Constitución."),
    # Comunicación escrita
    ("Comunicación escrita", "Ortografía", M, None, "¿Cuál palabra está escrita correctamente?", ["Exámen", "Examen", "Exsamen", "Ecsamen"], "B", "«Examen» es grave terminada en n: no lleva tilde."),
    ("Comunicación escrita", "Puntuación", M, None, "¿Cuál oración usa correctamente la coma?", ["Paula, presentó el informe.", "Paula presentó el informe, el viernes y el sábado, la sustentación.", "Paula, la representante del grupo, presentó el informe.", "Paula presentó, el informe."], "C", "La aposición explicativa va entre comas."),
    ("Comunicación escrita", "Coherencia", M, None, "¿Qué conector completa mejor la frase? «La API estaba documentada; ___, el equipo la probó sin dificultad.»", ["por lo tanto", "aunque", "en cambio", "sin embargo"], "A", "Se expresa una consecuencia."),
    ("Comunicación escrita", "Estructura del texto", VF, None, "La introducción de un ensayo suele presentar el tema y la tesis.", V_F, "A", "Es la función habitual de la introducción."),
    ("Comunicación escrita", "Concordancia", M, None, "¿Cuál oración tiene concordancia correcta?", ["Los estudiantes llegó temprano", "La mayoría de los asistentes votó a favor", "El grupo de docentes llegaron tarde a la reunión y se fue", "Las pregunta fueron difíciles"], "B", "El núcleo «la mayoría» concuerda con el verbo en singular."),
    # Inglés
    ("Inglés", "Gramática", M, None, "Choose the correct option: They ___ watching a movie right now.", ["is", "are", "was", "be"], "B", "Present continuous with «they»: are watching."),
    ("Inglés", "Comprensión", M, "«Carlos works at a software company. He starts at 8 a.m. and usually finishes at 5 p.m. On Fridays he works from home.»",
     "Where does Carlos work on Fridays?", ["At the office", "At home", "At the university", "He does not work"], "B", "The text says «On Fridays he works from home»."),
    ("Inglés", "Vocabulario", M, None, "Which word is the opposite of «cheap»?", ["Expensive", "Small", "Easy", "Quick"], "A", "Cheap ↔ expensive."),
    ("Inglés", "Gramática", VF, None, "«I have visited Bogotá last year» is grammatically correct.", V_F, "B", "With a specific past time use simple past: I visited."),
    # Genérica TyT (Sistemas)
    ("Genérica TyT", "Desarrollo de software", M, None, "¿Qué código de estado HTTP indica que el usuario no está autenticado?", ["200", "401", "404", "500"], "B", "401 Unauthorized: falta autenticación."),
    ("Genérica TyT", "Bases de datos", M, None, "¿Qué sentencia SQL se usa para modificar registros existentes?", ["INSERT", "UPDATE", "SELECT", "CREATE"], "B", "UPDATE modifica filas existentes."),
    ("Genérica TyT", "Redes", M, None, "¿Qué protocolo cifra la comunicación entre el navegador y un sitio web?", ["HTTP", "FTP", "HTTPS", "SMTP"], "C", "HTTPS usa TLS para cifrar."),
    ("Genérica TyT", "Desarrollo de software", VF, None, "En Git, el comando «commit» guarda los cambios en el historial del repositorio local.", V_F, "A", "commit registra una instantánea en el repositorio local."),
]
