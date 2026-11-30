import { Link } from 'react-router-dom'
// Tamaño del logotipo (.na-hero__logo), el mismo que en el menú de la portada.
import '../../styles/landing-hero.css'
import LogoNeuroAudio from './LogoNeuroAudio'

/**
 * Menú de /contacto: el logotipo oficial (el mismo de la portada) vuelve a
 * la portada y, a la derecha, «Iniciar sesión» y «Empezar gratis».
 */
function NavSimple() {
  return (
    <nav className="na-nav">
      <Link
        to="/"
        className="na-nav__logo na-hero__logo"
        aria-label="NeuroAudio, inicio"
      >
        <LogoNeuroAudio />
      </Link>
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

export default NavSimple
