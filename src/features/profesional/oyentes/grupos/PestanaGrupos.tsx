import { useState } from 'react'
import { Link as EnlaceRouter } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import CircularProgress from '@mui/material/CircularProgress'
import Paper from '@mui/material/Paper'
import Typography from '@mui/material/Typography'
import AddRounded from '@mui/icons-material/AddRounded'
import WorkspacesOutlined from '@mui/icons-material/WorkspacesOutlined'
import { ErrorGrupo, crearGrupo } from '../../../grupos/grupoService'
import { MAX_GRUPOS, textoPersonas, type Grupo } from '../../../grupos/modelo'
import { animacionEntrada } from '../../theme/movimiento'
import { useDatosOyentes } from '../DatosOyentes'
import { contenidoDelGrupo, personasPorGrupo } from '../personas'
import { useContenido } from '../useContenido'
import { useTonoGrupo } from './ChipGrupo'
import DialogoGrupo from './DialogoGrupo'

/** Los tres pasos de arriba de la pestaña. */
export const PASOS_GRUPOS = [
  'Crea tus listas o programas.',
  'Crea un grupo.',
  'Añade personas al grupo y dale sus listas o programas.',
] as const

const textoContenido = (n: number) =>
  n === 1 ? '1 lista o programa' : `${n} listas y programas`

/** Pestaña «Grupos» de la página Oyentes. */
function PestanaGrupos() {
  const { uid, grupos, personas, error, reintentar, avisar } = useDatosOyentes()
  const { contenido } = useContenido(uid)
  const [creando, setCreando] = useState(false)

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
        No se pudieron cargar tus grupos. Revisa tu conexión.
      </Alert>
    )
  }
  if (!grupos || !personas) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}>
        <CircularProgress aria-label="Cargando tus grupos" />
      </Box>
    )
  }

  const cuantas = personasPorGrupo(personas)
  const lleno = grupos.length >= MAX_GRUPOS

  const crear = async (datos: Parameters<typeof crearGrupo>[1]) => {
    try {
      await crearGrupo(uid, datos, grupos.length)
      avisar(`Grupo «${datos.nombre.trim()}» creado`)
      return null
    } catch (e) {
      if (e instanceof ErrorGrupo) return e.message
      console.error('No se pudo crear el grupo', e)
      return 'No se pudo crear el grupo. Inténtalo de nuevo.'
    }
  }

  return (
    <>
      <ComoFunciona />

      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          flexWrap: 'wrap',
          mb: 2,
        }}
      >
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {grupos.length} de {MAX_GRUPOS} grupos
        </Typography>
        <Box sx={{ flex: 1 }} />
        <Button
          variant="outlined"
          startIcon={<AddRounded />}
          onClick={() => setCreando(true)}
          disabled={lleno}
          sx={{ borderRadius: 999, px: 2.25 }}
        >
          Crear grupo
        </Button>
      </Box>
      {lleno && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Tienes {MAX_GRUPOS} grupos, el máximo. Elimina alguno para crear otro.
        </Alert>
      )}

      {grupos.length === 0 ? (
        <Paper
          variant="outlined"
          sx={[
            { px: 3, py: 6, textAlign: 'center' },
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
            <WorkspacesOutlined />
          </Box>
          <Typography variant="h6" component="p" sx={{ fontWeight: 400 }}>
            Todavía no tienes grupos
          </Typography>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ mt: 1, maxWidth: 460, mx: 'auto' }}
          >
            Un grupo reúne a varias personas para darles las mismas listas o
            programas. Tus oyentes no ven los grupos.
          </Typography>
        </Paper>
      ) : (
        <Box
          component="ul"
          aria-label="Tus grupos"
          sx={{
            listStyle: 'none',
            m: 0,
            p: 0,
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'repeat(2, minmax(0, 1fr))',
              lg: 'repeat(3, minmax(0, 1fr))',
            },
            gap: 2,
          }}
        >
          {grupos.map((g, i) => (
            <TarjetaGrupo
              key={g.id}
              grupo={g}
              indice={i}
              personas={cuantas.get(g.id) ?? 0}
              contenido={
                contenido
                  ? contenidoDelGrupo(g.id, contenido.listas, contenido.programas).length
                  : null
              }
            />
          ))}
        </Box>
      )}

      {creando && (
        <DialogoGrupo onGuardar={crear} onCerrar={() => setCreando(false)} />
      )}
    </>
  )
}

/** Explicación en tres pasos. */
function ComoFunciona() {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: { xs: 2, sm: 2.5 },
        mb: 2.5,
        bgcolor: 'transparent',
      }}
    >
      <Typography sx={{ fontWeight: 500, mb: 1.5 }}>
        Cómo funcionan los grupos
      </Typography>
      <Box
        component="ol"
        sx={{
          listStyle: 'none',
          m: 0,
          p: 0,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' },
          gap: 1.5,
        }}
      >
        {PASOS_GRUPOS.map((paso, i) => (
          <Box
            component="li"
            key={paso}
            sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start' }}
          >
            <Box
              aria-hidden="true"
              sx={{
                width: 26,
                height: 26,
                flexShrink: 0,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                fontSize: 13,
                fontWeight: 600,
                bgcolor: 'primary.light',
                color: 'primary.dark',
              }}
            >
              {i + 1}
            </Box>
            <Typography variant="body2" sx={{ pt: 0.375 }}>
              {paso}
            </Typography>
          </Box>
        ))}
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
        Lo que es para todos lo ven todos tus oyentes, estén o no en un grupo.
        Tus oyentes no ven los grupos ni quién más está en ellos.
      </Typography>
    </Paper>
  )
}

function TarjetaGrupo({
  grupo,
  indice,
  personas,
  contenido,
}: {
  grupo: Grupo
  indice: number
  personas: number
  /** null mientras carga. */
  contenido: number | null
}) {
  const tono = useTonoGrupo(grupo.color)
  return (
    <Box
      component="li"
      sx={animacionEntrada({ retardo: 40 + Math.min(indice, 8) * 30 })}
    >
      <ButtonBase
        component={EnlaceRouter}
        to={`/profesional/oyentes/grupos/${encodeURIComponent(grupo.id)}`}
        aria-label={`Abrir el grupo ${grupo.nombre}`}
        sx={{
          width: '100%',
          height: '100%',
          textAlign: 'left',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          border: 1,
          borderColor: 'divider',
          borderRadius: 2,
          bgcolor: 'background.paper',
          overflow: 'hidden',
          transition: 'box-shadow 150ms ease, border-color 150ms ease',
          '@media (hover: hover) and (pointer: fine)': {
            '&:hover': {
              borderColor: 'transparent',
              boxShadow:
                '0 1px 2px rgba(60,64,67,.3), 0 1px 3px 1px rgba(60,64,67,.15)',
            },
          },
        }}
      >
        <Box sx={{ height: 4, bgcolor: tono.punto }} />
        <Box sx={{ p: 2, flex: 1, display: 'flex', flexDirection: 'column' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
            <Box
              aria-hidden="true"
              sx={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                flexShrink: 0,
                display: 'grid',
                placeItems: 'center',
                bgcolor: tono.fondo,
                color: tono.texto,
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              {grupo.nombre.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() ?? '·'}
            </Box>
            <Typography sx={{ fontWeight: 500, minWidth: 0 }} noWrap>
              {grupo.nombre}
            </Typography>
          </Box>
          {grupo.descripcion && (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{
                mt: 1,
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {grupo.descripcion}
            </Typography>
          )}
          <Box sx={{ flex: 1 }} />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
            {textoPersonas(personas)}
            {contenido !== null && ` · ${textoContenido(contenido)}`}
          </Typography>
        </Box>
      </ButtonBase>
    </Box>
  )
}

export default PestanaGrupos
