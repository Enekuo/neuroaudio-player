import { useState } from 'react'
import { Link as EnlaceRouter } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Typography from '@mui/material/Typography'
import type { AudioProfesional } from '../../audiosProfesional/modelo'
import type { Grupo } from '../../grupos/modelo'
import {
  LIMITES_LISTA,
  nombreLista,
  type ListaProfesional,
} from '../../listasProfesional/modelo'
import type { DatosDeAccesos } from '../../programasProfesional/accesos'
import { guardarConAccesos } from '../../programasProfesional/escribirConAccesos'
import { paraQuienDeLista, textoParaQuien } from '../../programasProfesional/paraQuien'
import { AHORA, type Operacion } from '../../programasProfesional/planEscritura'

/** Los ids con los que este audio puede estar en una lista (él y su original). */
export const idsDelAudio = (audio: Pick<AudioProfesional, 'id' | 'deMisAudios'>) =>
  [audio.id, ...(audio.deMisAudios ? [audio.deMisAudios] : [])]

/**
 * En qué listas y programas está un audio general (por su id o el de su
 * original en la Biblioteca).
 */
export function dondeEsta(
  audio: Pick<AudioProfesional, 'id' | 'deMisAudios'>,
  accesos: Pick<DatosDeAccesos, 'listas' | 'programas'>,
) {
  const ids = idsDelAudio(audio)
  return {
    listas: (accesos.listas ?? []).filter((l) => l.audios.some((id) => ids.includes(id))),
    programas: accesos.programas.filter((p) => p.pasos.some((id) => ids.includes(id))),
  }
}

/**
 * «Listas y programas» de un audio general: en cuáles está y, con casillas,
 * añadirlo a una lista o quitarlo. Se añade su original de la Biblioteca
 * (si lo tiene); a los programas se añade desde el programa.
 */
function DialogoListasDelAudio({
  uid,
  audio,
  accesos,
  grupos,
  onCerrar,
  onAviso,
}: {
  uid: string
  audio: AudioProfesional
  accesos: DatosDeAccesos
  grupos: readonly Grupo[]
  onCerrar: () => void
  onAviso: (texto: string) => void
}) {
  const listas = accesos.listas ?? []
  const ids = idsDelAudio(audio)
  const inicial = new Set(dondeEsta(audio, accesos).listas.map((l) => l.id))
  const [marcadas, setMarcadas] = useState(inicial)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { programas } = dondeEsta(audio, accesos)
  const idParaAnadir = audio.deMisAudios ?? audio.id

  const cambios = listas.filter((l) => marcadas.has(l.id) !== inicial.has(l.id))

  const guardar = async () => {
    setGuardando(true)
    setError(null)
    try {
      const principal: Operacion[] = []
      const nuevas: ListaProfesional[] = listas.map((l) => {
        if (!cambios.includes(l)) return l
        const audios = marcadas.has(l.id)
          ? [...l.audios, idParaAnadir]
          : l.audios.filter((id) => !ids.includes(id))
        principal.push({
          tipo: 'update',
          ruta: `listasProfesional/${l.id}`,
          datos: { audios, actualizadoEn: AHORA },
        })
        return { ...l, audios }
      })
      await guardarConAccesos(uid, accesos, { principal, despues: { listas: nuevas } })
      onAviso('Listas guardadas.')
      onCerrar()
    } catch (e) {
      console.error('No se pudieron guardar las listas del audio', e)
      setError('No se pudo guardar. Inténtalo de nuevo.')
      setGuardando(false)
    }
  }

  return (
    <Dialog open onClose={() => !guardando && onCerrar()} maxWidth="sm" fullWidth aria-labelledby="listas-audio-titulo">
      <DialogTitle id="listas-audio-titulo" sx={{ overflowWrap: 'anywhere' }}>
        Listas y programas de «{audio.titulo}»
      </DialogTitle>
      <DialogContent dividers>
        <Typography sx={{ fontWeight: 500, mb: 0.5 }}>Listas</Typography>
        {listas.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Aún no tienes listas.{' '}
            <Box component={EnlaceRouter} to="/profesional/listas" sx={{ color: 'primary.main' }}>
              Crear una lista
            </Box>
          </Typography>
        ) : (
          <Box sx={{ mb: 2 }}>
            {listas.map((l) => {
              const marcada = marcadas.has(l.id)
              const llena = !marcada && l.audios.length >= LIMITES_LISTA.audios
              return (
                <Box
                  key={l.id}
                  component="label"
                  sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.25, cursor: llena ? 'default' : 'pointer' }}
                >
                  <Checkbox
                    checked={marcada}
                    disabled={guardando || llena}
                    onChange={() =>
                      setMarcadas((m) => {
                        const n = new Set(m)
                        if (n.has(l.id)) n.delete(l.id)
                        else n.add(l.id)
                        return n
                      })
                    }
                  />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography noWrap>{nombreLista(l)}</Typography>
                    <Typography variant="body2" color="text.secondary" noWrap>
                      {textoParaQuien(paraQuienDeLista(l, accesos.accesosLista ?? []), grupos)}
                      {l.estado === 'publicado' ? '' : ' · Borrador'}
                      {llena ? ' · Llena' : ''}
                    </Typography>
                  </Box>
                </Box>
              )
            })}
          </Box>
        )}

        <Typography sx={{ fontWeight: 500, mb: 0.5 }}>Programas</Typography>
        {programas.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No está en ningún programa. Los programas toman audios de tu
            Biblioteca: añádelo desde el programa.
          </Typography>
        ) : (
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {programas.map((p) => (
              <Typography component="li" variant="body2" key={p.id}>
                <Box
                  component={EnlaceRouter}
                  to={`/profesional/listas/programas/${p.id}`}
                  sx={{ color: 'text.primary' }}
                >
                  {p.titulo}
                </Box>
              </Typography>
            ))}
          </Box>
        )}

        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          Es un audio general: lo escuchan todos tus oyentes, esté o no en una
          lista. Para darle algo solo a un grupo, usa en su lista audios de tu
          Biblioteca que no estén en Audios.
        </Typography>
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onCerrar} disabled={guardando}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          sx={{ borderRadius: 999, px: 3 }}
          onClick={() => void guardar()}
          disabled={guardando || cambios.length === 0}
          startIcon={guardando ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default DialogoListasDelAudio
