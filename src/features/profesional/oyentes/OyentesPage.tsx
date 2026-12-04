import { useState, type MouseEvent } from 'react'
import {
  Link as EnlaceRouter,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Avatar from '@mui/material/Avatar'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import ListItemIcon from '@mui/material/ListItemIcon'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Paper from '@mui/material/Paper'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import AccountCircleOutlined from '@mui/icons-material/AccountCircleOutlined'
import LabelOutlined from '@mui/icons-material/LabelOutlined'
import MoreVertRounded from '@mui/icons-material/MoreVertRounded'
import PauseCircleOutlineRounded from '@mui/icons-material/PauseCircleOutlineRounded'
import PeopleOutlined from '@mui/icons-material/PeopleOutlined'
import PersonAddAlt1Rounded from '@mui/icons-material/PersonAddAlt1Rounded'
import PersonRemoveOutlined from '@mui/icons-material/PersonRemoveOutlined'
import PlayCircleOutlineRounded from '@mui/icons-material/PlayCircleOutlineRounded'
import SearchRounded from '@mui/icons-material/SearchRounded'
import { useAuth } from '../../auth/context/AuthContext'
import { MAX_INVITADOS } from '../../invitaciones/modelo'
import { MAX_OYENTES } from '../../perfilProfesional/modelo'
import { abrirPanelUtilidad } from '../layouts/utilidades'
import { ProveedorAccesos } from '../listas/ContextoAccesos'
import { animacionEntrada } from '../theme/movimiento'
import ChipEstado from './ChipEstado'
import { ProveedorDatosOyentes, useDatosOyentes } from './DatosOyentes'
import FichaOyente from './FichaOyente'
import { ChipsGrupos } from './grupos/ChipGrupo'
import PaginaGrupo from './grupos/PaginaGrupo'
import PestanaGrupos from './grupos/PestanaGrupos'
import { formatoFecha } from './formato'
import {
  filtrarPersonas,
  rutaFicha,
  type FiltroPersonas,
  type Persona,
} from './personas'

const audiosTexto = (n: number) => (n === 1 ? '1 audio' : `${n} audios`)

/**
 * «Oyentes» (/profesional/oyentes). Arriba, «Invitar oyente» (la misma
 * ventana que el botón del enlace de la barra derecha). Dos pestañas:
 * - Oyentes: la lista de Gmails con su estado y sus grupos, con buscador,
 *   filtro por estado y un menú por persona. Cada fila abre su ficha
 *   (/profesional/oyentes/{uid}, o /{correo} si aún no ha entrado).
 * - Grupos (/profesional/oyentes/grupos): sus grupos; cada uno abre su
 *   página (/profesional/oyentes/grupos/{grupoId}).
 */
function OyentesPage() {
  const { user } = useAuth()
  if (!user) {
    return (
      <Alert severity="warning">Inicia sesión para ver a tus oyentes.</Alert>
    )
  }
  return (
    <ProveedorDatosOyentes uid={user.uid}>
      <Routes>
        <Route index element={<ConPestanas pestana="oyentes" />} />
        <Route path="grupos" element={<ConPestanas pestana="grupos" />} />
        <Route
          path="grupos/:grupoId"
          element={
            <ProveedorAccesos uid={user.uid}>
              <PaginaGrupo />
            </ProveedorAccesos>
          }
        />
        <Route path=":oyenteUid" element={<FichaOyente uid={user.uid} />} />
      </Routes>
    </ProveedorDatosOyentes>
  )
}

/** Cabecera, «Invitar oyente» y las dos pestañas. */
function ConPestanas({ pestana }: { pestana: 'oyentes' | 'grupos' }) {
  return (
    <Box component="section" aria-labelledby="oyentes-titulo">
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 2,
          flexWrap: 'wrap',
          mb: 1.5,
        }}
      >
        <Box sx={{ flex: '1 1 320px', minWidth: 0 }}>
          <Typography
            id="oyentes-titulo"
            variant="h5"
            component="h1"
            sx={{ fontWeight: 400 }}
          >
            Oyentes
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
            Las personas que te siguen. Mientras su vínculo esté activo, ven tus
            audios generales y los que les envías.
          </Typography>
        </Box>
        <Button
          variant="contained"
          disableElevation
          startIcon={<PersonAddAlt1Rounded />}
          onClick={() => abrirPanelUtilidad('invitar')}
          sx={{ borderRadius: 999, px: 2.5, flexShrink: 0 }}
        >
          Invitar oyente
        </Button>
      </Box>

      <Tabs
        value={pestana}
        aria-label="Oyentes y grupos"
        sx={{ mb: 2.5, borderBottom: 1, borderColor: 'divider', minHeight: 44 }}
      >
        <Tab
          value="oyentes"
          label="Oyentes"
          component={EnlaceRouter}
          to="/profesional/oyentes"
          sx={{ minHeight: 44 }}
        />
        <Tab
          value="grupos"
          label="Grupos"
          component={EnlaceRouter}
          to="/profesional/oyentes/grupos"
          sx={{ minHeight: 44 }}
        />
      </Tabs>

      {pestana === 'oyentes' ? <PestanaOyentes /> : <PestanaGrupos />}
    </Box>
  )
}

function PestanaOyentes() {
  const { personas, oyentes, grupos, envios, error, reintentar } =
    useDatosOyentes()
  const [busqueda, setBusqueda] = useState('')
  const [estado, setEstado] = useState<FiltroPersonas>('todos')

  if (error) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={reintentar}>
            Reintentar
          </Button>
        }
      >
        No se pudieron cargar tus oyentes. Revisa tu conexión.
      </Alert>
    )
  }
  if (!personas || !grupos || !envios) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}>
        <CircularProgress aria-label="Cargando tus oyentes" />
      </Box>
    )
  }
  if (personas.length === 0) {
    return (
      <Paper
        variant="outlined"
        sx={[
          { px: 3, py: 7, textAlign: 'center' },
          animacionEntrada({ retardo: 60 }),
        ]}
      >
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
          <PeopleOutlined />
        </Box>
        <Typography variant="h6" component="p" sx={{ fontWeight: 400 }}>
          Todavía no tienes oyentes
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mt: 1, maxWidth: 460, mx: 'auto' }}
        >
          Pulsa «Invitar oyente» y añade el Gmail de tu cliente. Cuando entre
          con ese Gmail, tendrá acceso a tu contenido.
        </Typography>
      </Paper>
    )
  }

  // Cuántos audios de Biblioteca tiene cada persona.
  const audiosDe = new Map<string, number>()
  for (const e of envios)
    audiosDe.set(e.oyenteUid, (audiosDe.get(e.oyenteUid) ?? 0) + 1)
  const enLista = personas.filter((p) => p.invitado).length
  const activos = personas.filter((p) => p.estado === 'activo').length
  const visibles = filtrarPersonas(personas, { busqueda, estado })

  return (
    <>
      <Box
        sx={{
          display: 'flex',
          gap: 1.5,
          flexWrap: 'wrap',
          alignItems: 'center',
          mb: 2,
        }}
      >
        <TextField
          size="small"
          placeholder="Buscar por nombre o correo"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          sx={{ flex: '1 1 220px', maxWidth: 360 }}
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
        <TextField
          select
          size="small"
          label="Estado"
          value={estado}
          onChange={(e) => setEstado(e.target.value as FiltroPersonas)}
          sx={{ minWidth: 190 }}
        >
          <MenuItem value="todos">Todos</MenuItem>
          <MenuItem value="activo">Han entrado</MenuItem>
          <MenuItem value="pendiente">Aún no han entrado</MenuItem>
          <MenuItem value="pausado">En pausa</MenuItem>
        </TextField>
        <Box sx={{ flex: 1 }} />
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {enLista} de {MAX_INVITADOS}
        </Typography>
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        {personas.length === 1 ? '1 oyente' : `${personas.length} oyentes`} ·{' '}
        {activos === 1 ? '1 activo' : `${activos} activos`}
      </Typography>
      {(oyentes?.length ?? 0) >= MAX_OYENTES && (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          El panel muestra como mucho {MAX_OYENTES} oyentes a la vez. Si
          tienes más, algunos no aparecen en esta lista.
        </Alert>
      )}

      {visibles.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 5, px: 2, textAlign: 'center' }}>
          <Typography color="text.secondary">
            Nadie coincide con la búsqueda.
          </Typography>
        </Paper>
      ) : (
        <Paper
          variant="outlined"
          component="ul"
          aria-label="Tus oyentes"
          sx={{ listStyle: 'none', m: 0, p: 0, overflow: 'hidden' }}
        >
          {visibles.map((persona, indice) => (
            <FilaPersona
              key={persona.clave}
              persona={persona}
              audios={
                persona.oyente ? (audiosDe.get(persona.oyente.oyenteUid) ?? 0) : 0
              }
              primera={indice === 0}
            />
          ))}
        </Paper>
      )}
    </>
  )
}

function FilaPersona({
  persona,
  audios,
  primera,
}: {
  persona: Persona
  audios: number
  primera: boolean
}) {
  const { grupos } = useDatosOyentes()
  const fecha = persona.fecha ? formatoFecha.format(persona.fecha) : '—'
  const textoFecha =
    persona.estado === 'pendiente' ? `Añadido el ${fecha}` : `Desde ${fecha}`
  const inicial =
    persona.nombre.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() ?? '?'
  const pendiente = persona.estado === 'pendiente'

  return (
    <Box
      component="li"
      sx={{
        display: 'flex',
        alignItems: 'center',
        borderTop: primera ? 'none' : '1px solid',
        borderColor: 'divider',
      }}
    >
      <ButtonBase
        component={EnlaceRouter}
        to={`/profesional/oyentes/${rutaFicha(persona)}`}
        aria-label={`Abrir la ficha de ${persona.nombre}`}
        sx={{
          flex: 1,
          minWidth: 0,
          textAlign: 'left',
          display: 'grid',
          gridTemplateColumns: {
            xs: '40px minmax(0, 1fr)',
            sm: '40px minmax(0, 1fr) minmax(0, 220px) auto 110px 80px',
          },
          alignItems: 'center',
          gap: { xs: 1.25, sm: 2 },
          pl: { xs: 1.5, sm: 2 },
          pr: 1,
          py: 1.5,
          transition: 'background-color 150ms ease',
          '&:hover': { bgcolor: 'action.hover' },
        }}
      >
        <Avatar
          sx={{
            width: 40,
            height: 40,
            bgcolor: pendiente ? 'pro.hover' : 'primary.light',
            color: pendiente ? 'text.secondary' : 'primary.main',
            fontSize: 16,
          }}
        >
          {inicial}
        </Avatar>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: 500 }} noWrap>
            {persona.nombre}
          </Typography>
          {persona.nombre !== persona.correo && (
            <Typography variant="body2" color="text.secondary" noWrap>
              {persona.correo || '—'}
            </Typography>
          )}
          {/* En el móvil, el resto de datos debajo del nombre. */}
          <Box
            sx={{
              display: { xs: 'flex', sm: 'none' },
              gap: 0.75,
              alignItems: 'center',
              flexWrap: 'wrap',
              mt: 0.75,
            }}
          >
            <ChipEstado estado={persona.estado} />
            <ChipsGrupos ids={persona.grupos} grupos={grupos ?? []} max={2} />
            <Typography variant="body2" color="text.secondary">
              {pendiente ? textoFecha : `${audiosTexto(audios)} · ${textoFecha}`}
            </Typography>
          </Box>
          {persona.estado === 'pausado' && persona.oyente?.estadoCambiadoEn && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: 'block', mt: 0.25 }}
            >
              En pausa desde {formatoFecha.format(persona.oyente.estadoCambiadoEn)}
            </Typography>
          )}
        </Box>
        <Box sx={{ display: { xs: 'none', sm: 'block' }, minWidth: 0 }}>
          <ChipsGrupos ids={persona.grupos} grupos={grupos ?? []} max={2} />
        </Box>
        <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
          <ChipEstado estado={persona.estado} />
        </Box>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ display: { xs: 'none', sm: 'block' }, whiteSpace: 'nowrap' }}
          title={pendiente ? 'Fecha en que lo añadiste' : 'Fecha de entrada'}
        >
          {fecha}
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{
            display: { xs: 'none', sm: 'block' },
            whiteSpace: 'nowrap',
            textAlign: 'right',
            fontVariantNumeric: 'tabular-nums',
          }}
          title="Audios de Biblioteca que tiene"
        >
          {pendiente ? '—' : audiosTexto(audios)}
        </Typography>
      </ButtonBase>
      <MenuPersona persona={persona} />
    </Box>
  )
}

/** Menú de cada persona: ficha, grupos, pausar o reanudar, quitar. */
function MenuPersona({ persona }: { persona: Persona }) {
  const navigate = useNavigate()
  const { cambiarGrupos, pedirPausar, reanudar, pedirQuitar } = useDatosOyentes()
  const [ancla, setAncla] = useState<HTMLElement | null>(null)
  const cerrar = () => setAncla(null)
  const hacer = (accion: () => void) => () => {
    cerrar()
    accion()
  }

  return (
    <>
      <IconButton
        aria-label={`Más opciones de ${persona.nombre}`}
        aria-haspopup="menu"
        onClick={(e: MouseEvent<HTMLElement>) => setAncla(e.currentTarget)}
        sx={{ mr: { xs: 0.5, sm: 1 }, flexShrink: 0 }}
      >
        <MoreVertRounded />
      </IconButton>
      <Menu
        anchorEl={ancla}
        open={ancla !== null}
        onClose={cerrar}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem onClick={hacer(() => navigate(`/profesional/oyentes/${rutaFicha(persona)}`))}>
          <ListItemIcon>
            <AccountCircleOutlined fontSize="small" />
          </ListItemIcon>
          Ver ficha
        </MenuItem>
        {persona.invitado && (
          <MenuItem onClick={hacer(() => cambiarGrupos(persona))}>
            <ListItemIcon>
              <LabelOutlined fontSize="small" />
            </ListItemIcon>
            Cambiar grupos
          </MenuItem>
        )}
        {persona.estado === 'activo' && (
          <MenuItem onClick={hacer(() => pedirPausar(persona))}>
            <ListItemIcon>
              <PauseCircleOutlineRounded fontSize="small" />
            </ListItemIcon>
            Pausar
          </MenuItem>
        )}
        {persona.estado === 'pausado' && (
          <MenuItem onClick={hacer(() => reanudar(persona))}>
            <ListItemIcon>
              <PlayCircleOutlineRounded fontSize="small" />
            </ListItemIcon>
            Reanudar
          </MenuItem>
        )}
        {persona.invitado && (
          <MenuItem
            onClick={hacer(() => pedirQuitar(persona))}
            sx={{ color: 'error.main' }}
          >
            <ListItemIcon sx={{ color: 'inherit' }}>
              <PersonRemoveOutlined fontSize="small" />
            </ListItemIcon>
            Quitar de la lista
          </MenuItem>
        )}
      </Menu>
    </>
  )
}

export default OyentesPage
