export function errorPanelDocente(error) {
  const status = error?.response?.status;
  if (status === 401)
    return { mensaje: 'Tu sesión no es válida. Vuelve a iniciar sesión.', reintentar: false };
  if (status === 403)
    return { mensaje: 'No tienes permisos para consultar esta información.', reintentar: false };
  if (status === 400)
    return {
      mensaje: 'La solicitud no es válida. Vuelve a seleccionar el curso.',
      reintentar: false,
    };
  if (status === 404)
    return { mensaje: 'No se encontró el recurso solicitado.', reintentar: false };
  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT')
    return { mensaje: 'El servidor tardó demasiado. Intenta de nuevo.', reintentar: true };
  if (error?.code === 'ERR_NETWORK' || (!error?.response && error?.request))
    return { mensaje: 'No se pudo conectar. Revisa tu conexión.', reintentar: true };
  return { mensaje: 'No se pudo cargar la información. Intenta de nuevo.', reintentar: true };
}
