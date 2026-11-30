/**
 * Copia un texto al portapapeles. Usa la API del navegador y, si no está
 * (navegador antiguo o página sin permiso), el método clásico con un campo
 * oculto. Devuelve si se pudo.
 */
export async function copiarAlPortapapeles(
  texto: string,
  entorno: {
    clipboard?: Pick<Clipboard, 'writeText'>
    documento?: Document
  } = {
    clipboard: typeof navigator !== 'undefined' ? navigator.clipboard : undefined,
    documento: typeof document !== 'undefined' ? document : undefined,
  },
) {
  try {
    if (entorno.clipboard) {
      await entorno.clipboard.writeText(texto)
      return true
    }
  } catch {
    // Sin permiso: se prueba el método clásico.
  }
  const d = entorno.documento
  if (!d) return false
  const campo = d.createElement('textarea')
  campo.value = texto
  campo.setAttribute('readonly', '')
  campo.style.position = 'fixed'
  campo.style.opacity = '0'
  d.body.appendChild(campo)
  campo.select()
  try {
    return d.execCommand('copy')
  } catch {
    return false
  } finally {
    campo.remove()
  }
}
