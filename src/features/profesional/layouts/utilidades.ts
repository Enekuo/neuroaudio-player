/**
 * Paneles de la barra de utilidades del panel profesional (derecha en
 * escritorio, fila arriba en móvil). Solo uno abierto a la vez.
 */
export type PanelUtilidad = 'ayuda' | 'soporte' | 'invitar'

/**
 * Qué panel queda abierto al pulsar un botón: abrir uno cierra el otro y
 * pulsar el del panel abierto lo cierra.
 */
export function alternarPanel(
  abierto: PanelUtilidad | null,
  pulsado: PanelUtilidad,
): PanelUtilidad | null {
  return abierto === pulsado ? null : pulsado
}

/** Aviso para abrir un panel desde otra parte del panel (p. ej. el Dashboard). */
export const EVENTO_ABRIR_UTILIDAD = 'na:abrir-utilidad'

/** Abre un panel de la barra (si ya está abierto, se queda abierto). */
export function abrirPanelUtilidad(panel: PanelUtilidad) {
  window.dispatchEvent(
    new CustomEvent<PanelUtilidad>(EVENTO_ABRIR_UTILIDAD, { detail: panel }),
  )
}

/** Título de cada panel, arriba del todo. */
export const TITULO_PANEL: Record<PanelUtilidad, string> = {
  ayuda: 'Ayuda',
  soporte: 'Soporte',
  invitar: 'Invitar a tus oyentes',
}

/** Ancho de la barra de iconos de la derecha (escritorio). */
export const ANCHO_BARRA_UTILIDADES = 60
/** Ancho del panel de Ayuda/Soporte en escritorio (en móvil, todo el ancho). */
export const ANCHO_PANEL_UTILIDAD = 380
