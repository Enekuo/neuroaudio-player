import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  escucharAudio,
  escucharAudiosParaMi,
  escucharEnviosParaMi,
} from '../../audiosProfesional/audioProfesionalService'
import type { AudioProfesional } from '../../audiosProfesional/modelo'
import {
  itemsParaTi,
  vigilarRecibidos,
  type AudioRecibido,
} from '../../audiosProfesional/recibidos'
import { useAuth } from '../../auth/context/AuthContext'
import { useListasDelOyente } from '../../listasProfesional/useListasDelOyente'
import { useProgramasDelOyente } from '../../programasProfesional/useProgramasDelOyente'
import type { ProfesionalDelOyente } from '../ordenProfesionales'
import { useProfesionalesDelOyente } from '../useProfesionalesDelOyente'
import { AvatarProfesional } from './FotoPerfil'
import FilasParaTi from './FilasParaTi'

/**
 * «Para ti» arriba del todo en Inicio: un bloque por cada profesional que le
 * ha preparado algo solo a él (audios a medida, o listas y programas que
 * tiene él solo), con su foto. Lo de sus grupos no va aquí: se ve en la
 * página del profesional, como lo demás. Sin nada personal, no sale nada.
 */
function ParaTiInicio() {
  const { profesionales } = useProfesionalesDelOyente()
  if (profesionales.length === 0) return null
  return (
    <>
      {profesionales.map((p) => (
        <BloqueParaTi key={p.uid} profesional={p} />
      ))}
    </>
  )
}

function BloqueParaTi({ profesional }: { profesional: ProfesionalDelOyente }) {
  const { user } = useAuth()
  const oyenteUid = user?.uid ?? null
  const uid = profesional.uid
  const [personales, setPersonales] = useState<AudioProfesional[] | null>(null)
  const [recibidos, setRecibidos] = useState<AudioRecibido[] | null>(null)
  const { privados } = useProgramasDelOyente(uid, oyenteUid, true)
  const { soloMias } = useListasDelOyente(uid, oyenteUid, true)

  useEffect(() => {
    if (!oyenteUid) return
    const cancelar = [
      escucharAudiosParaMi(uid, oyenteUid, setPersonales, () => setPersonales([])),
      vigilarRecibidos(
        uid,
        (onEnvios, onError) => escucharEnviosParaMi(uid, oyenteUid, onEnvios, onError),
        escucharAudio,
        setRecibidos,
        () => setRecibidos([]),
      ),
    ]
    return () => cancelar.forEach((c) => c())
  }, [uid, oyenteUid])

  if (!personales || !recibidos || !privados || !soloMias) return null
  const audios = itemsParaTi(personales, recibidos)
  if (audios.length === 0 && privados.length === 0 && soloMias.length === 0) return null

  const nombre = profesional.perfil.nombre.trim() || 'Tu profesional'
  const idTitulo = `para-ti-${uid}`
  return (
    <section className="para-ti" aria-labelledby={idTitulo}>
      <div className="para-ti__cabecera">
        <Link to={`/app/profesional/${uid}`} className="para-ti__foto" aria-label={nombre}>
          <AvatarProfesional
            profesionalUid={uid}
            nombre={nombre}
            fotos={profesional.perfil.fotos}
            fotoPrincipalId={profesional.perfil.fotoPrincipalId}
            tamano={48}
            alt=""
          />
        </Link>
        <div className="para-ti__titulos">
          <p className="para-ti__antetitulo">Para ti</p>
          <h2 id={idTitulo} className="para-ti__titulo">
            {nombre} te ha preparado esto
          </h2>
        </div>
      </div>
      <FilasParaTi profesionalUid={uid} audios={audios} listas={soloMias} programas={privados} />
    </section>
  )
}

export default ParaTiInicio
