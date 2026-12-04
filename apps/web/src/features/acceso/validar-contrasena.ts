export function validarContrasenaNueva(valor: string): string | undefined {
  if (Array.from(valor).length < 12) return 'Usa al menos 12 caracteres.';
  if (new TextEncoder().encode(valor).length > 72 || valor.includes('\0')) {
    return 'Usa una contraseña más corta y sin caracteres no válidos.';
  }
}
