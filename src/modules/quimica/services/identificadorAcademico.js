export function esIdAcademico(id) {
  return (
    ['number', 'string'].includes(typeof id) &&
    /^[1-9]\d*$/.test(String(id)) &&
    Number.isSafeInteger(Number(id))
  );
}

export function validarIdAcademico(id) {
  if (!esIdAcademico(id)) {
    throw new TypeError('Se requiere un identificador entero positivo.');
  }
  return String(id);
}
