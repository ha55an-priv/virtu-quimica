// Solo mocks de pruebas. No son preguntas, ids ni confirmaciones de la API real.
export function crearIntentoMock() {
  return {
    status: 'success',
    data: {
      intentoId: 91,
      leccion: { id: 27 },
      totalPreguntas: 5,
      preguntas: [51, 13, 42, 8, 29].map((id, i) => ({
        id,
        orden: 5 - i,
        enunciado: `Pregunta simulada ${i + 1}`,
        opciones: Array.from({ length: 4 }, (_, j) => ({
          id: 100 + i * 10 + j,
          texto: `Alternativa simulada ${i + 1}-${j + 1}`,
        })),
      })),
    },
  };
}

export function crearConfirmacionMock(intento, indice, cambios = {}) {
  const pregunta = intento.data.preguntas[indice];
  return {
    status: 'success',
    data: {
      preguntaId: pregunta.id,
      respuestasConfirmadas: indice + 1,
      totalPreguntas: 5,
      esCorrecta: false,
      opcionCorrectaId: pregunta.opciones[1].id,
      explicacion: 'Explicación simulada del servidor',
      ...cambios,
    },
  };
}
