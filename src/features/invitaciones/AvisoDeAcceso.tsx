import { useEffect, useState } from 'react'
import '../../styles/aviso-acceso.css'
import { useNavigate } from 'react-router-dom'
import type { PerfilProfesional } from '../perfilProfesional/modelo'
import { escucharPerfil } from '../perfilProfesional/perfilService'
import { AvatarProfesional } from '../perfilProfesional/vista/FotoPerfil'
import { cerrarAvisoDeAcceso, useAvisoDeAcceso } from './avisosDeAcceso'

/** Lo que dura el aviso a la vista si no se toca. */
const DURACION_MS = 7000

/**
 * Aviso corto de la app (arriba, en el centro) la primera vez que alguien
 * tiene acceso a un profesional: su foto y «Ya tienes acceso al contenido
 * de {nombre}». Se cierra solo; tocándolo, lleva a su perfil.
 */
function AvisoDeAcceso() {
  const profesionalUid = useAvisoDeAcceso()
  const [perfil, setPerfil] = useState<{ uid: string; datos: PerfilProfesional | null } | null>(null)

  useEffect(() => {
    if (!profesionalUid) return
    return escucharPerfil(
      profesionalUid,
      (datos) => setPerfil({ uid: profesionalUid, datos }),
      () => setPerfil({ uid: profesionalUid, datos: null }),
    )
  }, [profesionalUid])

  // Cuando ya se sabe qué enseñar, cuenta su tiempo.
  const listo = !!profesionalUid && perfil?.uid === profesionalUid
  useEffect(() => {
    if (!listo) return
    const t = window.setTimeout(cerrarAvisoDeAcceso, DURACION_MS)
    return () => window.clearTimeout(t)
  }, [listo, profesionalUid])

  if (!profesionalUid || !listo) return null
  return (
    <VistaAvisoDeAcceso
      key={profesionalUid}
      profesionalUid={profesionalUid}
      perfil={perfil?.datos ?? null}
    />
  )
}

/** Lo que se ve (se prueba solo). */
export function VistaAvisoDeAcceso({
  profesionalUid,
  perfil,
}: {
  profesionalUid: string
  perfil: PerfilProfesional | null
}) {
  const navigate = useNavigate()
  const nombre = perfil?.nombre.trim() || 'tu profesional'

  const abrir = () => {
    cerrarAvisoDeAcceso()
    navigate(`/app/profesional/${profesionalUid}`)
  }

  return (
    <div className="aviso-acceso" role="status" aria-live="polite">
      <button type="button" className="aviso-acceso__cuerpo" onClick={abrir}>
        <AvatarProfesional
          profesionalUid={profesionalUid}
          nombre={perfil?.nombre ?? ''}
          fotos={perfil?.fotos ?? []}
          fotoPrincipalId={perfil?.fotoPrincipalId ?? null}
          tamano={44}
          className="aviso-acceso__foto"
          alt=""
        />
        <span className="aviso-acceso__texto">
          Ya tienes acceso al contenido de <strong>{nombre}</strong>
        </span>
      </button>
      <button
        type="button"
        className="aviso-acceso__cerrar"
        aria-label="Cerrar aviso"
        onClick={cerrarAvisoDeAcceso}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            d="M6 6l12 12M18 6 6 18"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  )
}

export default AvisoDeAcceso
