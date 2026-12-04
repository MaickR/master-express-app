const ESTADOS = ['borrador', 'pendiente', 'sincronizando', 'sincronizado', 'error', 'conflicto'];

export function claveCuenta(identidadId) {
  if (!Number.isInteger(identidadId) || identidadId < 1) {
    throw new Error('La cola exige una identidad válida.');
  }
  return `cuenta:${identidadId}`;
}

function operacionValida(operacion) {
  if (!operacion || typeof operacion.operationId !== 'string' || !/^[0-9a-f-]{36}$/i.test(operacion.operationId)) {
    throw new Error('La operación no tiene un identificador estable.');
  }
  if (!ESTADOS.includes(operacion.estado)) throw new Error('Estado de sincronización no reconocido.');
  const texto = JSON.stringify(operacion.contenido ?? {});
  if (/"password"|"clave"|"token"|"otp"|"codigo"|"cookie"/i.test(texto)) {
    throw new Error('La cola no admite credenciales ni códigos.');
  }
}

/** Cada cuenta solo lee su propio ámbito. El depósito puede ser memoria o un adaptador. */
export function crearCola(deposito) {
  const cubetas = deposito ?? new Map();
  return {
    async guardar(identidadId, operacion) {
      operacionValida(operacion);
      const clave = claveCuenta(identidadId);
      const actuales = cubetas.get(clave) ?? [];
      cubetas.set(clave, [...actuales.filter(item => item.operationId !== operacion.operationId), operacion]);
    },
    async listar(identidadId) {
      return [...(cubetas.get(claveCuenta(identidadId)) ?? [])];
    },
    async olvidar(identidadId) {
      cubetas.delete(claveCuenta(identidadId));
    },
  };
}
