import { useMemo, useState } from 'react'
import { Link as EnlaceRouter, useNavigate, useParams } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Avatar from '@mui/material/Avatar'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import InputAdornment from '@mui/material/InputAdornment'
import Paper from '@mui/material/Paper'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded'
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded'
import EditOutlined from '@mui/icons-material/EditOutlined'
import PersonAddAlt1Rounded from '@mui/icons-material/PersonAddAlt1Rounded'
import SearchRounded from '@mui/icons-material/SearchRounded'
import {
  ErrorGrupo,
  editarGrupo,
  eliminarGrupo,
} from '../../../grupos/grupoService'
import {
  MAX_GRUPOS_POR_PERSONA,
  anadirAGrupo,
  gruposVigentes,
  textoPersonas,
  type DatosGrupo,
  type Grupo,
} from '../../../grupos/modelo'
import {
  ErrorLista,
  cambiarGruposDeInvitado,
} from '../../../invitaciones/invitacionService'
import { animacionEntrada } from '../../theme/movimiento'
import { useDatosOyentes } from '../DatosOyentes'
import ChipEstado from '../ChipEstado'
import {
  filtrarPersonas,
  rutaFicha,
  type Persona,
} from '../personas'
import { PuntoGrupo, useTonoGrupo } from './ChipGrupo'
import ContenidoDelGrupo from './ContenidoDelGrupo'
import DialogoGrupo from './DialogoGrupo'

/** Página de un grupo (/profesional/oyentes/grupos/{grupoId}). */
function PaginaGrupo() {
  const { grupoId = '' } = useParams()
  const { grupos, personas, error, reintentar } = useDatosOyentes()

  if (error) {
    return (
      <Box>
        <Volver />
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={reintentar}>
              Reintentar
            </Button>
          }
        >
          No se pudo cargar el grupo. Revisa tu conexión.
        </Alert>
      </Box>
    )
  }
  if (!grupos || !personas) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}>
        <CircularProgress aria-label="Cargando el grupo" />
      </Box>
    )
  }
  const grupo = grupos.find((g) => g.id === grupoId)
  if (!grupo) {
    return (
      <Box>
        <Volver />
        <Alert severity="info">Este grupo ya no existe.</Alert>
      </Box>
    )
  }
  return <VistaGrupo grupo={grupo} personas={personas} />
}

function Volver() {
  return (
    <Button
      component={EnlaceRouter}
      to="/profesional/oyentes/grupos"
      startIcon={<ArrowBackRounded />}
      sx={{ mb: 2 }}
    >
      Grupos
    </Button>
  )
}

function VistaGrupo({ grupo, personas }: { grupo: Grupo; personas: Persona[] }) {
  const navigate = useNavigate()
  const { uid, avisar } = useDatosOyentes()
  const tono = useTonoGrupo(grupo.color)
  const [editando, setEditando] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [anadiendo, setAnadiendo] = useState(false)
  const [quitando, setQuitando] = useState<string | null>(null)

  const miembros = personas.filter((p) => p.grupos.includes(grupo.id))

  const guardar = async (datos: DatosGrupo) => {
    try {
      await editarGrupo(grupo, datos)
      avisar('Grupo guardado')
      return null
    } catch (e) {
      if (e instanceof ErrorGrupo) return e.message
      console.error('No se pudo guardar el grupo', e)
      return 'No se pudo guardar el grupo. Inténtalo de nuevo.'
    }
  }

  const eliminar = async () => {
    setOcupado(true)
    try {
      await eliminarGrupo(uid, grupo.id)
      avisar(`Grupo «${grupo.nombre}» eliminado`)
      navigate('/profesional/oyentes/grupos')
    } catch (e) {
      console.error('No se pudo eliminar el grupo', e)
      avisar('No se pudo eliminar el grupo del todo. Inténtalo de nuevo.')
      setOcupado(false)
      setEliminando(false)
    }
  }

  const quitarDelGrupo = async (p: Persona) => {
    if (!p.invitado) return
    setQuitando(p.clave)
    try {
      await cambiarGruposDeInvitado(uid, p.invitado.correo, (actuales) =>
        actuales.filter((g) => g !== grupo.id),
      )
      avisar(`${p.nombre} ya no está en «${grupo.nombre}»`)
    } catch (e) {
      console.error('No se pudo quitar del grupo', e)
      avisar('No se pudo quitar del grupo. Inténtalo de nuevo.')
    } finally {
      setQuitando(null)
    }
  }

  return (
    <Box component="section" aria-labelledby="grupo-titulo">
      <Volver />

      <Paper
        variant="outlined"
        sx={[
          { mb: 3, overflow: 'hidden' },
          animacionEntrada({ retardo: 40 }),
        ]}
      >
        <Box sx={{ height: 4, bgcolor: tono.punto }} />
        <Box
          sx={{
            p: { xs: 2, sm: 3 },
            display: 'flex',
            gap: 2,
            alignItems: 'flex-start',
            flexWrap: 'wrap',
          }}
        >
          <Box sx={{ flex: '1 1 280px', minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
              <PuntoGrupo color={grupo.color} tamano={14} />
              <Typography
                id="grupo-titulo"
                variant="h5"
                component="h1"
                sx={{ fontWeight: 400, minWidth: 0, overflowWrap: 'anywhere' }}
              >
                {grupo.nombre}
              </Typography>
            </Box>
            {grupo.descripcion && (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mt: 1, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}
              >
                {grupo.descripcion}
              </Typography>
            )}
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              {textoPersonas(miembros.length)} · Solo lo ves tú
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              variant="outlined"
              startIcon={<EditOutlined />}
              onClick={() => setEditando(true)}
            >
              Editar
            </Button>
            <Button
              variant="outlined"
              color="error"
              startIcon={<DeleteOutlineRounded />}
              onClick={() => setEliminando(true)}
            >
              Eliminar
            </Button>
          </Box>
        </Box>
      </Paper>

      {/* Personas. */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
        <Typography id="grupo-personas" variant="h6" component="h2" sx={{ fontWeight: 400 }}>
          Personas
        </Typography>
        <Typography color="text.secondary">({miembros.length})</Typography>
        <Box sx={{ flex: 1 }} />
        <Button
          variant="outlined"
          startIcon={<PersonAddAlt1Rounded />}
          onClick={() => setAnadiendo(true)}
        >
          Añadir personas
        </Button>
      </Box>
      {miembros.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 5, px: 2, textAlign: 'center', mb: 3 }}>
          <Typography color="text.secondary">
            Todavía no hay nadie en este grupo.
          </Typography>
        </Paper>
      ) : (
        <Paper
          variant="outlined"
          component="ul"
          aria-labelledby="grupo-personas"
          sx={{ listStyle: 'none', m: 0, mb: 3, p: 0, overflow: 'hidden' }}
        >
          {miembros.map((p, i) => (
            <Box
              component="li"
              key={p.clave}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                px: { xs: 1.5, sm: 2 },
                py: 1.25,
                borderTop: i === 0 ? 'none' : '1px solid',
                borderColor: 'divider',
              }}
            >
              <Avatar
                sx={{
                  width: 36,
                  height: 36,
                  bgcolor: p.estado === 'pendiente' ? 'pro.hover' : 'primary.light',
                  color: p.estado === 'pendiente' ? 'text.secondary' : 'primary.main',
                  fontSize: 15,
                }}
              >
                {p.nombre.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() ?? '?'}
              </Avatar>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography
                  component={EnlaceRouter}
                  to={`/profesional/oyentes/${rutaFicha(p)}`}
                  sx={{
                    fontWeight: 500,
                    color: 'text.primary',
                    textDecoration: 'none',
                    display: 'block',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    '&:hover': { textDecoration: 'underline' },
                  }}
                >
                  {p.nombre}
                </Typography>
                {p.nombre !== p.correo && (
                  <Typography variant="body2" color="text.secondary" noWrap>
                    {p.correo}
                  </Typography>
                )}
              </Box>
              <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
                <ChipEstado estado={p.estado} />
              </Box>
              <Button
                size="small"
                color="error"
                onClick={() => void quitarDelGrupo(p)}
                disabled={quitando !== null}
                aria-label={`Quitar a ${p.nombre} del grupo`}
              >
                {quitando === p.clave ? (
                  <CircularProgress size={16} color="inherit" />
                ) : (
                  'Quitar'
                )}
              </Button>
            </Box>
          ))}
        </Paper>
      )}

      <ContenidoDelGrupo grupo={grupo} />

      {editando && (
        <DialogoGrupo
          grupo={grupo}
          onGuardar={guardar}
          onCerrar={() => setEditando(false)}
        />
      )}
      {anadiendo && (
        <DialogoAnadirPersonas
          grupo={grupo}
          personas={personas}
          onCerrar={() => setAnadiendo(false)}
        />
      )}

      <Dialog
        open={eliminando}
        onClose={() => !ocupado && setEliminando(false)}
        aria-labelledby="eliminar-grupo-titulo"
      >
        <DialogTitle id="eliminar-grupo-titulo" sx={{ overflowWrap: 'anywhere' }}>
          ¿Eliminar «{grupo.nombre}»?
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            No se borran las personas ni las listas: solo dejan de estar en este
            grupo. Quien veía algo solo por este grupo deja de verlo.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setEliminando(false)} disabled={ocupado}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            color="error"
            disableElevation
            onClick={() => void eliminar()}
            disabled={ocupado}
            sx={{ borderRadius: 999, px: 2.5 }}
          >
            {ocupado ? 'Eliminando…' : 'Eliminar'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

/** Añadir personas de la lista a un grupo (marcándolas). */
function DialogoAnadirPersonas({
  grupo,
  personas,
  onCerrar,
}: {
  grupo: Grupo
  personas: Persona[]
  onCerrar: () => void
}) {
  const { uid, avisar, grupos } = useDatosOyentes()
  // Los grupos que existen (un id de un grupo ya eliminado no cuenta).
  const existentes = useMemo(() => new Set((grupos ?? []).map((g) => g.id)), [grupos])
  const [busqueda, setBusqueda] = useState('')
  const [elegidas, setElegidas] = useState<string[]>([])
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Solo las de la lista de Gmails que aún no están en el grupo.
  const candidatas = useMemo(
    () => personas.filter((p) => p.invitado && !p.grupos.includes(grupo.id)),
    [personas, grupo.id],
  )
  const visibles = filtrarPersonas(candidatas, { busqueda, estado: 'todos' })

  const anadir = async () => {
    setGuardando(true)
    setError(null)
    const fallidas: Persona[] = []
    for (const clave of elegidas) {
      const p = candidatas.find((c) => c.clave === clave)
      if (!p?.invitado) continue
      try {
        await cambiarGruposDeInvitado(uid, p.invitado.correo, (actuales) =>
          anadirAGrupo(actuales, grupo.id, existentes),
        )
      } catch (e) {
        if (!(e instanceof ErrorLista)) console.error('No se pudo añadir al grupo', e)
        fallidas.push(p)
      }
    }
    setGuardando(false)
    if (fallidas.length > 0) {
      setError(`No se pudo añadir a ${fallidas.map((p) => p.nombre).join(', ')}. Inténtalo de nuevo.`)
      setElegidas(fallidas.map((p) => p.clave))
      return
    }
    avisar(
      elegidas.length === 1
        ? `Añadida 1 persona a «${grupo.nombre}»`
        : `Añadidas ${elegidas.length} personas a «${grupo.nombre}»`,
    )
    onCerrar()
  }

  return (
    <Dialog
      open
      onClose={() => !guardando && onCerrar()}
      maxWidth="sm"
      fullWidth
      aria-labelledby="anadir-personas-titulo"
    >
      <DialogTitle id="anadir-personas-titulo" sx={{ overflowWrap: 'anywhere' }}>
        Añadir personas a «{grupo.nombre}»
      </DialogTitle>
      <DialogContent dividers sx={{ px: { xs: 2, sm: 3 } }}>
        {candidatas.length === 0 ? (
          <Typography color="text.secondary">
            Todas las personas de tu lista ya están en este grupo. Para añadir a
            alguien nuevo, pulsa «Invitar oyente».
          </Typography>
        ) : (
          <>
            <TextField
              size="small"
              fullWidth
              placeholder="Buscar por nombre o correo"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              sx={{ mb: 1 }}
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
            <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
              {visibles.map((p) => {
                const llena =
                  gruposVigentes(p.grupos, existentes).length >= MAX_GRUPOS_POR_PERSONA
                const marcada = elegidas.includes(p.clave)
                return (
                  <Box component="li" key={p.clave}>
                    <Box
                      component="label"
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        py: 0.5,
                        cursor: llena ? 'default' : 'pointer',
                        opacity: llena ? 0.6 : 1,
                      }}
                    >
                      <Checkbox
                        checked={marcada}
                        disabled={llena}
                        onChange={() =>
                          setElegidas((e) =>
                            marcada ? e.filter((c) => c !== p.clave) : [...e, p.clave],
                          )
                        }
                      />
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography noWrap>{p.nombre}</Typography>
                        <Typography variant="body2" color="text.secondary" noWrap>
                          {llena
                            ? `Ya está en ${MAX_GRUPOS_POR_PERSONA} grupos, el máximo`
                            : p.nombre !== p.correo
                              ? p.correo
                              : ''}
                        </Typography>
                      </Box>
                      <ChipEstado estado={p.estado} />
                    </Box>
                  </Box>
                )
              })}
            </Box>
            {visibles.length === 0 && (
              <Typography color="text.secondary" sx={{ py: 2 }}>
                Nadie coincide con la búsqueda.
              </Typography>
            )}
          </>
        )}
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onCerrar} disabled={guardando}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          disableElevation
          sx={{ borderRadius: 999, px: 3 }}
          onClick={() => void anadir()}
          disabled={guardando || elegidas.length === 0}
          startIcon={
            guardando ? <CircularProgress size={16} color="inherit" /> : undefined
          }
        >
          {elegidas.length > 1 ? `Añadir ${elegidas.length}` : 'Añadir'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default PaginaGrupo
