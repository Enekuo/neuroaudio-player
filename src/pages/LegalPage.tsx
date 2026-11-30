import '../components/landing/fuentes'
import '../styles/landing-claro.css'
import '../styles/legal.css'
import { useEffect } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import Footer from '../components/landing/Footer'
import NavLanding from '../components/landing/NavLanding'
import {
  buscarDocumentoLegal,
  textoDeDocumento,
} from '../features/legal/documentos'
import { huecosPendientes, separarFecha } from '../features/legal/formato'
import TextoLegal from '../features/legal/TextoLegal'

/**
 * Páginas legales (/legal/aviso-legal, /legal/privacidad, /legal/cookies,
 * /legal/terminos, /legal/normas), claras como la landing: su menú, el
 * texto en una columna y su pie. Los textos viven en features/legal/textos.
 */
function LegalPage() {
  const { documento } = useParams()
  const doc = buscarDocumentoLegal(documento)
  const texto = doc ? textoDeDocumento(doc) : ''
  const { fecha, resto } = separarFecha(texto)

  // En local, aviso en la consola si quedan huecos [ ] por rellenar.
  useEffect(() => {
    if (!import.meta.env.DEV || !doc) return
    const huecos = huecosPendientes(texto)
    if (huecos.length > 0)
      console.warn(
        `/legal/${doc.slug}: ${huecos.length} huecos sin rellenar`,
        huecos,
      )
  }, [doc, texto])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [documento])

  // Fondo y barra de desplazamiento claros mientras se ve la página.
  useEffect(() => {
    const raiz = document.documentElement
    raiz.classList.add('na-legal-clara')
    return () => raiz.classList.remove('na-legal-clara')
  }, [])

  useEffect(() => {
    if (!doc) return
    const anterior = document.title
    document.title = `${doc.titulo} · NeuroAudio`
    return () => {
      document.title = anterior
    }
  }, [doc])

  if (!doc) return <Navigate to="/" replace />

  return (
    <div className="landing-root na-legal">
      <NavLanding />

      {/* Con key: al cambiar de documento, vuelve a entrar. */}
      <main key={doc.slug} className="na-legal__contenido">
        <header className="na-legal__cabecera">
          <h1 className="na-legal__titulo">{doc.titulo}</h1>
          {fecha && <p className="na-legal__fecha">{fecha}</p>}
        </header>
        <TextoLegal texto={resto} />
      </main>

      <Footer conBoton={false} />
    </div>
  )
}

export default LegalPage
