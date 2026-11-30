import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
// Estilos del menú (logo, enlaces y botón), junto a los de la portada.
import '../../styles/landing-hero.css'
import LogoNeuroAudio from './LogoNeuroAudio'

/**
 * Desde cuántos píxeles de desplazamiento el menú pasa a blanco. Una vuelta
 * de la rueda del ratón baja unos 100 px: con 110, la primera no lo cambia
 * y la segunda sí, nada más empezar a moverse.
 */
const UMBRAL_BAJADO = 110

/**
 * Menú de la landing: logotipo, enlaces y, a la derecha, «Iniciar sesión» y
 * «Empezar gratis». Lo usan la portada y las páginas legales. Fuera de la
 * portada (`enPortada={false}`), «Profesionales» lleva a esa sección de la
 * portada.
 *
 * En la portada (`fija`): arriba del todo, transparente sobre el hero, como
 * siempre; en cuanto se baja, se queda fijo arriba, blanco y algo más
 * compacto, y así sigue visible mientras se desplaza. Su hueco en el hero
 * se reserva, para que nada salte. (Copia de cómo estaba antes, en
 * .backups/header-landing-2026-11-28/.)
 */
function NavLanding({
  enPortada = false,
  fija = false,
}: {
  enPortada?: boolean
  fija?: boolean
}) {
  const menu = useRef<HTMLElement>(null)
  const [bajado, setBajado] = useState(false)
  const [alto, setAlto] = useState<number | null>(null)

  // Al bajar unos píxeles, blanco; al volver arriba del todo, transparente.
  useEffect(() => {
    if (!fija) return
    const comprobar = () => setBajado(window.scrollY > UMBRAL_BAJADO)
    comprobar()
    window.addEventListener('scroll', comprobar, { passive: true })
    return () => window.removeEventListener('scroll', comprobar)
  }, [fija])

  // El alto del menú arriba del todo (sin compactar): es su hueco en el hero.
  // Se mide antes de pintar (así el hero no salta), al volver a su sitio y
  // al cambiar el tamaño de la ventana; nunca en su versión compacta.
  useLayoutEffect(() => {
    const nodo = menu.current
    if (!fija || !nodo || bajado) return
    const medir = () => {
      if (!nodo.classList.contains('is-bajado')) setAlto(nodo.offsetHeight)
    }
    medir()
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [fija, bajado])

  const contenido = (
    <nav
      ref={menu}
      className={`na-nav na-nav--landing${fija ? ' na-nav--fija' : ''}${fija && bajado ? ' is-bajado' : ''}`}
    >
      {/* El mismo logotipo que el pie («N» + NeuroAudio). */}
      <Link
        to="/"
        className="na-nav__logo na-hero__logo"
        aria-label="NeuroAudio, inicio"
      >
        <LogoNeuroAudio />
      </Link>
      <ul className="na-nav__links">
        <li>Cómo funciona</li>
        <li>
          <a href={enPortada ? '#para-profesionales' : '/#para-profesionales'}>
            Profesionales
          </a>
        </li>
        <li>Precios</li>
        <li>
          <Link to="/contacto">Contacto</Link>
        </li>
      </ul>
      <div className="na-nav__actions">
        <Link to="/login" className="na-login">
          Iniciar sesión
        </Link>
        <Link to="/registro/profesional" className="na-btn-primary">
          Empezar gratis
        </Link>
      </div>
    </nav>
  )

  if (!fija) return contenido
  return (
    <div className="na-nav-hueco" style={alto ? { height: alto } : undefined}>
      {contenido}
    </div>
  )
}

export default NavLanding
