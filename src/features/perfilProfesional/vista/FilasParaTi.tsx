import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { AudioProfesional } from '../../audiosProfesional/modelo'
import type { ItemParaTi } from '../../audiosProfesional/recibidos'
import { useReproducirAudioProfesional } from '../../audiosProfesional/useReproducirAudioProfesional'
import FilaAudio from '../../library/components/FilaAudio'
import LibraryIcon from '../../library/components/LibraryIcon'
import type { ListaProfesional } from '../../listasProfesional/modelo'
import { nombreLista } from '../../listasProfesional/modelo'
import { usePlayer } from '../../player/context/PlayerContext'
import type { ProgramaDelOyente } from '../../programasProfesional/useProgramasDelOyente'
import { useMarcasOyente } from '../marcasOyente'
import { DescripcionAudio, IconoInfo } from './DescripcionAudio'
import FilaPrograma from './FilaPrograma'

const formatoFecha = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })

/**
 * Lo de «Para ti» de un profesional, en las filas de la app: los programas
 * y listas que tiene él solo y sus audios a medida, cada uno con la nota del
 * profesional, la fecha y «Nuevo» hasta que lo escucha. Se toca una fila y
 * suena (sin «Reproducir todo» ni «Aleatorio»).
 */
function FilasParaTi({
  profesionalUid,
  audios,
  listas = [],
  programas = [],
}: {
  profesionalUid: string
  audios: ItemParaTi[]
  listas?: ListaProfesional[]
  programas?: ProgramaDelOyente[]
}) {
  const { currentTrack, isPlaying, togglePlay } = usePlayer()
  const reproducirAudio = useReproducirAudioProfesional()
  const { esNuevo, marcar } = useMarcasOyente()
  const [descripcion, setDescripcion] = useState<AudioProfesional | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reproducir = async (audio: AudioProfesional) => {
    marcar(audio.id)
    if (currentTrack?.id === audio.id) {
      togglePlay()
      return
    }
    setError(null)
    if (!(await reproducirAudio(audio, profesionalUid))) {
      setError(`No se pudo cargar «${audio.titulo}». Inténtalo de nuevo.`)
    }
  }

  return (
    <>
      {error && <p className="lista-detalle__error">{error}</p>}
      <div className="library-section__list library-section__list--plana para-ti__filas">
        {programas.map((p) => (
          <FilaPrograma key={p.programa.id} profesionalUid={profesionalUid} datos={p} />
        ))}
        {listas.map((l) => (
          <div key={l.id} className="library-audio-row library-audio-row--fila">
            <Link to={`/app/profesional/${profesionalUid}/lista/${l.id}`} className="library-audio-row__main">
              <div className="library-audio-row__thumb" aria-hidden="true">
                <LibraryIcon name="music" />
              </div>
              <div className="library-audio-row__info">
                <h4>{nombreLista(l)}</h4>
                <p>{l.audios.length === 1 ? 'Lista · 1 audio' : `Lista · ${l.audios.length} audios`}</p>
              </div>
            </Link>
          </div>
        ))}
        {audios.map(({ audio, nota, fecha }) => (
          <div key={audio.id} className="para-ti__item">
            <FilaAudio
              name={audio.titulo}
              duration={audio.duracionSegundos}
              detalle={[
                fecha ? formatoFecha.format(fecha) : null,
                audio.contieneSalud ? 'Contenido de salud' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              distintivo={esNuevo(audio.id) ? 'Nuevo' : undefined}
              isDeleting={false}
              isPlaying={currentTrack?.id === audio.id && isPlaying}
              onPlay={() => void reproducir(audio)}
              opciones={
                audio.descripcion.trim()
                  ? [
                      {
                        etiqueta: 'Ver descripción',
                        icono: <IconoInfo />,
                        onClick: () => setDescripcion(audio),
                      },
                    ]
                  : []
              }
            />
            {nota && <p className="para-ti__nota">{nota}</p>}
          </div>
        ))}
      </div>
      {descripcion && <DescripcionAudio audio={descripcion} onCerrar={() => setDescripcion(null)} />}
    </>
  )
}

export default FilasParaTi
