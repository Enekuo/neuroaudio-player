import { useEffect, useMemo, useState } from 'react'
import { Link as EnlaceRouter } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Avatar from '@mui/material/Avatar'
import Box from '@mui/material/Box'
import ButtonBase from '@mui/material/ButtonBase'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import InputAdornment from '@mui/material/InputAdornment'
import Paper from '@mui/material/Paper'
import Snackbar from '@mui/material/Snackbar'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import PersonOutlineRounded from '@mui/icons-material/PersonOutlineRounded'
import SearchRounded from '@mui/icons-material/SearchRounded'
import { escucharMisAudiosPersonales } from '../../audiosProfesional/audioProfesionalService'
import type { AudioProfesional } from '../../audiosProfesional/modelo'
import { filtrarTarjetas, tarjetasPersonas } from '../../audiosProfesional/paraUnaPersona'
import type { OyenteDelProfesional } from '../../perfilProfesional/modelo'
import { escucharMisInvitados } from '../../invitaciones/invitacionService'
import { useAccesos } from '../listas/ContextoAccesos'
import { formatoFecha } from '../oyentes/formato'
import { animacionEntrada } from '../theme/movimiento'
import PersonasInactivas from './PersonasInactivas'

const audiosTexto = (n: number) => (n === 1 ? '1 audio' : `${n} audios`)

/**
 * Pestaña «Para una persona», organizada por persona: una tarjeta por
 * cliente (cuántos audios tiene y cuándo recibió el último); cada una abre
 * su página, con sus audios y sus notas. Abajo del todo, «Personas
 * inactivas». Lo de aquí nunca va a listas ni programas.
 */
function AudiosPersonales({ uid }: { uid: string }) {
  const { accesos, error } = useAccesos()
  const [personales, setPersonales] = useState<AudioProfesional[] | null>(null)
  const [errorPersonales, setErrorPersonales] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  // Los Gmails de su lista: una inactiva que vuelve a estar ya no sale
  // entre las inactivas (está como «Aún no ha entrado»).
  const [correos, setCorreos] = useState<Set<string> | null>(null)
  useEffect(
    () =>
      escucharMisInvitados(
        uid,
        (lista) => setCorreos(new Set(lista.map((i) => i.correo))),
        () => setCorreos(new Set()),
      ),
    [uid],
  )

  useEffect(
    () => escucharMisAudiosPersonales(uid, setPersonales, () => setErrorPersonales(true)),
    [uid],
  )

  const tarjetas = useMemo(
    () =>
      accesos && personales && correos
        ? tarjetasPersonas(
            accesos.vinculos as OyenteDelProfesional[],
            {
              envios: accesos.envios,
              biblioteca: accesos.biblioteca,
              personales,
            },
            correos,
          )
        : null,
    [accesos, personales, correos],
  )

  if (error || errorPersonales) {
    return <Alert severity="error">No se pudieron cargar tus audios. Revisa tu conexión.</Alert>
  }
  if (!tarjetas) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}>
        <CircularProgress aria-label="Cargando" />
      </Box>
    )
  }

  const visibles = filtrarTarjetas(tarjetas.vigentes, busqueda)

  return (
    <>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Audios que solo escucha una persona, cada uno con su nota. Entra en la
        tarjeta de alguien para enviarle o subirle uno.
      </Typography>

      {tarjetas.vigentes.length === 0 ? (
        <Paper variant="outlined" sx={[{ px: 3, py: 6, textAlign: 'center' }, animacionEntrada({ retardo: 60 })]}>
          <Box
            sx={{
              width: 56,
              height: 56,
              mx: 'auto',
              mb: 2,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              bgcolor: 'primary.light',
              color: 'primary.main',
            }}
          >
            <PersonOutlineRounded />
          </Box>
          <Typography variant="h6" component="p" sx={{ fontWeight: 400 }}>
            Todavía no tienes oyentes
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Cuando alguien entre con su Gmail, tendrá aquí su tarjeta.
          </Typography>
        </Paper>
      ) : (
        <>
          <TextField
            size="small"
            placeholder="Buscar por nombre o correo"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            sx={{ mb: 2, width: '100%', maxWidth: 360 }}
            slotProps={{
              htmlInput: { 'aria-label': 'Buscar por nombre o correo' },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRounded fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
          {visibles.length === 0 ? (
            <Paper variant="outlined" sx={{ py: 5, px: 2, textAlign: 'center' }}>
              <Typography color="text.secondary">Nadie coincide con la búsqueda.</Typography>
            </Paper>
          ) : (
            <Box
              component="ul"
              aria-label="Tus oyentes"
              sx={{
                listStyle: 'none',
                m: 0,
                p: 0,
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' },
                gap: 2,
              }}
            >
              {visibles.map((t, i) => {
                const pausa = t.oyente.estado === 'pausado'
                return (
                  <Box component="li" key={t.oyente.oyenteUid} sx={animacionEntrada({ retardo: 40 + Math.min(i, 8) * 30 })}>
                    <ButtonBase
                      component={EnlaceRouter}
                      to={`/profesional/audios/personas/${encodeURIComponent(t.oyente.oyenteUid)}`}
                      aria-label={`Abrir los audios de ${t.nombre}`}
                      sx={{
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.5,
                        textAlign: 'left',
                        p: 2,
                        border: 1,
                        borderColor: 'divider',
                        borderRadius: 2,
                        bgcolor: 'background.paper',
                        transition: 'box-shadow 150ms ease, border-color 150ms ease',
                        '@media (hover: hover) and (pointer: fine)': {
                          '&:hover': {
                            borderColor: 'transparent',
                            boxShadow: '0 1px 2px rgba(60,64,67,.3), 0 1px 3px 1px rgba(60,64,67,.15)',
                          },
                        },
                      }}
                    >
                      <Avatar sx={{ width: 40, height: 40, bgcolor: 'primary.light', color: 'primary.main' }}>
                        {t.nombre.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() ?? '?'}
                      </Avatar>
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography sx={{ fontWeight: 500 }} noWrap>
                          {t.nombre}
                        </Typography>
                        <Typography variant="body2" color="text.secondary" noWrap>
                          {audiosTexto(t.audios)}
                          {t.ultimo ? ` · Último el ${formatoFecha.format(t.ultimo)}` : ''}
                        </Typography>
                      </Box>
                      {pausa && <Chip size="small" variant="outlined" color="warning" label="En pausa" />}
                    </ButtonBase>
                  </Box>
                )
              })}
            </Box>
          )}
        </>
      )}

      <PersonasInactivas uid={uid} tarjetas={tarjetas.inactivas} onAviso={setAviso} />

      <Snackbar open={aviso !== null} autoHideDuration={4000} onClose={() => setAviso(null)} message={aviso} />
    </>
  )
}

export default AudiosPersonales
