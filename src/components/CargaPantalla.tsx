import '@fontsource/dm-sans/400.css'
import LogoNeuroAudio from './landing/LogoNeuroAudio'
import '../styles/carga.css'

type Props = {
  /** 'claro': fondo del panel profesional. 'oscuro': fondo de la app del oyente. */
  tono?: 'claro' | 'oscuro'
}

/**
 * Pantalla de espera con la identidad del inicio de sesión: el logotipo de
 * NeuroAudio y, debajo, una barra fina (azul → naranja) que se desliza. Se usa en los pasos que hay antes de ver el panel (sesión,
 * tipo de cuenta, descarga del panel) para que se vea un único indicador
 * continuo, sin parpadeos entre pasos.
 */
function CargaPantalla({ tono = 'claro' }: Props) {
  return (
    <div className={`carga-pantalla carga-pantalla--${tono}`} role="status" aria-busy="true">
      <div className="carga-pantalla__contenido">
        <LogoNeuroAudio />
        <span className="carga-pantalla__pista" aria-hidden="true">
          <span className="carga-pantalla__barra" />
        </span>
        {tono === 'claro' ? (
          <span className="carga-pantalla__subtitulo">Preparando tu panel…</span>
        ) : null}
      </div>
      <span className="carga-pantalla__texto">Cargando…</span>
    </div>
  )
}

export default CargaPantalla
