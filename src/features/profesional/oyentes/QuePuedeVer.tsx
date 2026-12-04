import type { ReactNode } from 'react'
import { Link as EnlaceRouter } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Paper from '@mui/material/Paper'
import Typography from '@mui/material/Typography'
import LabelOutlined from '@mui/icons-material/LabelOutlined'
import PersonOutlineRounded from '@mui/icons-material/PersonOutlineRounded'
import PublicRounded from '@mui/icons-material/PublicRounded'
import WorkspacesOutlined from '@mui/icons-material/WorkspacesOutlined'
import { animacionEntrada } from '../theme/movimiento'
import { useDatosOyentes } from './DatosOyentes'
import { PuntoGrupo } from './grupos/ChipGrupo'
import { quePuedeVer, type Contenido, type Persona } from './personas'
import { useContenido } from './useContenido'

const audios = (n: number) => (n === 1 ? '1 audio' : `${n} audios`)

/**
 * «Qué puede ver» en la ficha de una persona, en tres partes: lo que es para
 * todos, lo de sus grupos y lo que es solo suyo. Solo lo publicado. Si aún
 * no ha entrado, es lo que verá al entrar.
 */
function QuePuedeVer({ persona }: { persona: Persona }) {
  const { uid, grupos, envios, cambiarGrupos } = useDatosOyentes()
  const { contenido, error } = useContenido(uid)
  const pendiente = persona.estado === 'pendiente'

  let cuerpo: ReactNode
  if (error) {
    cuerpo = (
      <Alert severity="error">
        No se pudo cargar lo que puede ver. Revisa tu conexión.
      </Alert>
    )
  } else if (!contenido || !grupos || !envios) {
    cuerpo = (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}>
        <CircularProgress size={24} aria-label="Cargando lo que puede ver" />
      </Box>
    )
  } else {
    const ver = quePuedeVer({
      oyenteUid: persona.oyente?.oyenteUid ?? null,
      grupos: persona.grupos,
      todosLosGrupos: grupos,
      envios,
      ...contenido,
    })
    const nGrupos = ver.porGrupos.length
    cuerpo = (
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
          gap: 2,
        }}
      >
        <Parte
          icono={<PublicRounded fontSize="small" />}
          titulo="Para todos"
          explicacion="Lo que ven todos tus oyentes."
        >
          <Linea>{audios(ver.paraTodos.audios)} generales</Linea>
          <ListaContenido contenido={ver.paraTodos.contenido} vacio="Ninguna lista ni programa para todos." />
        </Parte>

        <Parte
          icono={<WorkspacesOutlined fontSize="small" />}
          titulo="Por sus grupos"
          explicacion={
            nGrupos === 0
              ? 'No está en ningún grupo.'
              : nGrupos === 1
                ? 'Está en 1 grupo.'
                : `Está en ${nGrupos} grupos.`
          }
          accion={
            persona.invitado && (
              <Button
                size="small"
                startIcon={<LabelOutlined />}
                onClick={() => cambiarGrupos(persona)}
              >
                Cambiar grupos
              </Button>
            )
          }
        >
          {ver.porGrupos.map(({ grupo, contenido: suyo }) => (
            <Box key={grupo.id} sx={{ mb: 1.25 }}>
              <Box
                component={EnlaceRouter}
                to={`/profesional/oyentes/grupos/${encodeURIComponent(grupo.id)}`}
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.75,
                  color: 'text.primary',
                  textDecoration: 'none',
                  fontWeight: 500,
                  fontSize: 14,
                  '&:hover': { textDecoration: 'underline' },
                }}
              >
                <PuntoGrupo color={grupo.color} />
                {grupo.nombre}
              </Box>
              <ListaContenido contenido={suyo} vacio="Aún sin listas ni programas." />
            </Box>
          ))}
        </Parte>

        <Parte
          icono={<PersonOutlineRounded fontSize="small" />}
          titulo="Solo para esta persona"
          explicacion="Nadie más lo ve."
        >
          {pendiente ? (
            <Typography variant="body2" color="text.secondary">
              Podrás enviarle audios cuando entre con su Gmail.
            </Typography>
          ) : (
            <>
              <Linea>{audios(ver.soloSuyo.envios)} de Biblioteca</Linea>
              <Linea>{audios(ver.soloSuyo.personales)} hechos para esta persona</Linea>
              <ListaContenido contenido={ver.soloSuyo.contenido} vacio="Ninguna lista ni programa solo para esta persona." />
            </>
          )}
        </Parte>
      </Box>
    )
  }

  return (
    <Box
      component="section"
      aria-labelledby="que-puede-ver"
      sx={[{ mb: 3 }, animacionEntrada({ retardo: 60 })]}
    >
      <Typography id="que-puede-ver" variant="h6" component="h2" sx={{ fontWeight: 400 }}>
        {pendiente ? 'Qué podrá ver' : 'Qué puede ver'}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        {pendiente
          ? 'Cuando entre en NeuroAudio con este Gmail, verá esto al momento. Solo cuenta lo publicado.'
          : persona.estado === 'pausado'
            ? 'Ahora está en pausa y no ve nada. Al reanudar, verá esto. Solo cuenta lo publicado.'
            : 'Solo cuenta lo publicado, mientras su vínculo esté activo.'}
      </Typography>
      {cuerpo}
    </Box>
  )
}

function Parte({
  icono,
  titulo,
  explicacion,
  accion,
  children,
}: {
  icono: ReactNode
  titulo: string
  explicacion: string
  accion?: ReactNode
  children: ReactNode
}) {
  return (
    <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.25 }}>
        <Box
          aria-hidden="true"
          sx={{
            width: 28,
            height: 28,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            bgcolor: 'primary.light',
            color: 'primary.main',
            flexShrink: 0,
          }}
        >
          {icono}
        </Box>
        <Typography component="h3" sx={{ fontWeight: 500, flex: 1, minWidth: 0 }}>
          {titulo}
        </Typography>
        {accion}
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.25 }}>
        {explicacion}
      </Typography>
      {children}
    </Paper>
  )
}

function Linea({ children }: { children: ReactNode }) {
  return (
    <Typography variant="body2" sx={{ mb: 0.5 }}>
      {children}
    </Typography>
  )
}

function ListaContenido({
  contenido,
  vacio,
}: {
  contenido: Contenido[]
  vacio: string
}) {
  if (contenido.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        {vacio}
      </Typography>
    )
  }
  return (
    <Box component="ul" sx={{ m: 0, pl: 2.25 }}>
      {contenido.map((c) => (
        <Typography component="li" variant="body2" key={c.id} sx={{ overflowWrap: 'anywhere' }}>
          {c.titulo}{' '}
          <Box component="span" sx={{ color: 'text.secondary' }}>
            · {c.tipo === 'lista' ? 'Lista' : 'Programa'}
          </Box>
        </Typography>
      ))}
    </Box>
  )
}

export default QuePuedeVer
