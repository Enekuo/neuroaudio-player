import { Link } from 'react-router-dom'
// Estilos del menú (logo, enlaces y botón), junto a los de la portada.
import '../../styles/landing-hero.css'
import LogoNeuroAudio from './LogoNeuroAudio'

/**
 * Menú de la landing: logotipo, enlaces y, a la derecha, «Iniciar sesión» y
 * «Empezar gratis». Lo usan la portada y las páginas legales. Fuera de la
 * portada (`enPortada={false}`), «Profesionales» lleva a esa sección de la
 * portada.
 */
function NavLanding({ enPortada = false }: { enPortada?: boolean }) {
  return (
    <nav className="na-nav na-nav--landing">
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
}

export default NavLanding
