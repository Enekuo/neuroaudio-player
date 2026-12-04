import { useEffect, useState } from 'react'
import { Link as EnlaceRouter } from 'react-router-dom'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import Paper from '@mui/material/Paper'
import Typography from '@mui/material/Typography'
import { escucharMisAudiosPersonales } from '../../audiosProfesional/audioProfesionalService'
import type { AudioProfesional } from '../../audiosProfesional/modelo'
import type { TarjetaPersona } from '../../audiosProfesional/paraUnaPersona'
import { eliminarAudiosDePersona } from '../../audiosProfesional/paraUnaPersonaService'
import { ErrorLista, anadirInvitado } from '../../invitaciones/invitacionService'
import { etiquetaOyente, type OyenteDelProfesional } from '../../perfilProfesional/modelo'
import { useAccesos } from '../listas/ContextoAccesos'
import { formatoFecha } from '../oyentes/formato'

const audiosTexto = (n: number) => (n === 1 ? '1 audio' : `${n} audios`)

/**
 * «Volver a añadir» (su Gmail vuelve a tu lista: al entrar, recupera todo
 * lo suyo) y «Eliminar sus audios» (lo borra todo, con confirmación).
 */
export function AccionesInactiva({
  uid,
  oyente,
  onAviso,
}: {
  uid: string
  oyente: OyenteDelProfesional
  onAviso: (texto: string) => void
}) {
  const { accesos } = useAccesos()
  const [personales, setPersonales] = useState<AudioProfesional[] | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [ocupado, setOcupado] = useState<'anadir' | 'eliminar' | null>(null)
  const nombre = etiquetaOyente(oyente)

  useEffect(() => escucharMisAudiosPersonales(uid, setPersonales, () => setPersonales(null)), [uid])

  const volver = async () => {
    if (!oyente.email) {
      onAviso('No tenemos su Gmail. Añádelo desde «Invitar oyente».')
      return
    }
    setOcupado('anadir')
    try {
      await anadirInvitado(uid, oyente.email)
      onAviso(`${oyente.email} vuelve a estar en tu lista. Al entrar, recupera todo lo suyo.`)
    } catch (e) {
      onAviso(e instanceof ErrorLista ? e.message : 'No se pudo añadir. Inténtalo de nuevo.')
    } finally {
      setOcupado(null)
    }
  }

  const eliminar = async () => {
    if (!accesos || !personales) return
    setOcupado('eliminar')
    try {
      await eliminarAudiosDePersona(uid, accesos, oyente.oyenteUid, personales)
      onAviso(`Se han eliminado los audios y el registro de ${nombre}.`)
    } catch (e) {
      console.error('No se pudo eliminar todo', e)
      onAviso('No se pudo eliminar todo. Inténtalo de nuevo: lo que ya se borró no vuelve.')
    } finally {
      setOcupado(null)
      setConfirmar(false)
    }
  }

  return (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      <Button size="small" onClick={() => void volver()} disabled={ocupado !== null}>
        {ocupado === 'anadir' ? <CircularProgress size={16} color="inherit" /> : 'Volver a añadir'}
      </Button>
      <Button
        size="small"
        color="error"
        onClick={() => setConfirmar(true)}
        disabled={ocupado !== null || !accesos || !personales}
      >
        Eliminar sus audios
      </Button>

      <Dialog open={confirmar} onClose={() => ocupado === null && setConfirmar(false)} aria-labelledby="eliminar-persona-titulo">
        <DialogTitle id="eliminar-persona-titulo" sx={{ overflowWrap: 'anywhere' }}>
          ¿Eliminar los audios de {nombre}?
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            Se borran del todo, y no se puede deshacer: los audios hechos para
            esta persona (también de tu Biblioteca), los que le enviaste, sus
            notas, sus listas y programas solo para ella, tu nota privada y su
            registro. Los audios de tu Biblioteca que no eran solo suyos se
            quedan.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmar(false)} disabled={ocupado !== null}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            color="error"
            disableElevation
            onClick={() => void eliminar()}
            disabled={ocupado !== null}
            sx={{ borderRadius: 999, px: 2.5 }}
          >
            {ocupado === 'eliminar' ? 'Eliminando…' : 'Eliminar todo'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

/**
 * «Personas inactivas», al final de «Para una persona»: atenuado, las que
 * quitaste de tu lista, con sus audios guardados. No tienen acceso a nada.
 */
function PersonasInactivas({
  uid,
  tarjetas,
  onAviso,
}: {
  uid: string
  tarjetas: TarjetaPersona[]
  onAviso: (texto: string) => void
}) {
  if (tarjetas.length === 0) return null
  return (
    <Box component="section" aria-labelledby="inactivas-titulo" sx={{ mt: 5 }}>
      <Typography id="inactivas-titulo" variant="h6" component="h2" sx={{ fontWeight: 400 }}>
        Personas inactivas
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        Ya no están en tu lista de Gmails y no tienen acceso a nada. Sus audios
        se guardan: vuelve a añadirlas para que los recuperen, o elimínalos.
      </Typography>
      <Paper
        variant="outlined"
        component="ul"
        aria-labelledby="inactivas-titulo"
        sx={{ listStyle: 'none', m: 0, p: 0, overflow: 'hidden', bgcolor: 'transparent' }}
      >
        {tarjetas.map((t, i) => (
          <Box
            component="li"
            key={t.oyente.oyenteUid}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
              flexWrap: 'wrap',
              px: { xs: 1.5, sm: 2 },
              py: 1.25,
              borderTop: i === 0 ? 'none' : '1px solid',
              borderColor: 'divider',
            }}
          >
            <ButtonBase
              component={EnlaceRouter}
              to={`/profesional/audios/personas/${encodeURIComponent(t.oyente.oyenteUid)}`}
              sx={{ flex: '1 1 220px', minWidth: 0, justifyContent: 'flex-start', textAlign: 'left', opacity: 0.6, borderRadius: 1 }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography noWrap>{t.nombre}</Typography>
                <Typography variant="body2" color="text.secondary" noWrap>
                  {audiosTexto(t.audios)}
                  {t.oyente.estadoCambiadoEn ? ` · Quitada el ${formatoFecha.format(t.oyente.estadoCambiadoEn)}` : ''}
                </Typography>
              </Box>
            </ButtonBase>
            <AccionesInactiva uid={uid} oyente={t.oyente} onAviso={onAviso} />
          </Box>
        ))}
      </Paper>
    </Box>
  )
}

export default PersonasInactivas
