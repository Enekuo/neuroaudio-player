import Box from '@mui/material/Box'
import Tooltip from '@mui/material/Tooltip'
import { useTheme } from '@mui/material/styles'
import {
  TONOS_GRUPO,
  type ColorGrupo,
  type Grupo,
} from '../../../grupos/modelo'

/** El tono de un color de grupo en el modo actual (claro u oscuro). */
export function useTonoGrupo(color: ColorGrupo) {
  const modo = useTheme().palette.mode
  return TONOS_GRUPO[color][modo]
}

/** El círculo de color de un grupo. */
export function PuntoGrupo({
  color,
  tamano = 10,
}: {
  color: ColorGrupo
  tamano?: number
}) {
  const tono = useTonoGrupo(color)
  return (
    <Box
      component="span"
      aria-hidden="true"
      sx={{
        width: tamano,
        height: tamano,
        borderRadius: '50%',
        flexShrink: 0,
        bgcolor: tono.punto,
        display: 'inline-block',
      }}
    />
  )
}

/** Etiqueta de un grupo: su color de fondo, un punto y su nombre. */
export function ChipGrupo({ grupo }: { grupo: Grupo }) {
  const tono = useTonoGrupo(grupo.color)
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.625,
        maxWidth: 180,
        height: 24,
        px: 1,
        borderRadius: 999,
        bgcolor: tono.fondo,
        color: tono.texto,
        fontSize: 12,
        fontWeight: 500,
        lineHeight: 1,
        whiteSpace: 'nowrap',
      }}
    >
      <PuntoGrupo color={grupo.color} tamano={8} />
      <Box
        component="span"
        sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}
      >
        {grupo.nombre}
      </Box>
    </Box>
  )
}

/**
 * Los grupos de una persona (los que aún existen), como mucho `max`; el
 * resto, en «+N» con sus nombres al pasar el ratón.
 */
export function ChipsGrupos({
  ids,
  grupos,
  max = 3,
}: {
  ids: readonly string[]
  grupos: readonly Grupo[]
  max?: number
}) {
  const suyos = grupos.filter((g) => ids.includes(g.id))
  if (suyos.length === 0) return null
  const resto = suyos.slice(max)
  return (
    <Box
      component="span"
      sx={{ display: 'inline-flex', flexWrap: 'wrap', gap: 0.5, minWidth: 0 }}
    >
      {suyos.slice(0, max).map((g) => (
        <ChipGrupo key={g.id} grupo={g} />
      ))}
      {resto.length > 0 && (
        <Tooltip title={resto.map((g) => g.nombre).join(', ')}>
          <Box
            component="span"
            tabIndex={0}
            aria-label={`Y ${resto.length} grupos más: ${resto.map((g) => g.nombre).join(', ')}`}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              height: 24,
              px: 1,
              borderRadius: 999,
              bgcolor: 'pro.hover',
              color: 'text.secondary',
              fontSize: 12,
              fontWeight: 500,
            }}
          >
            +{resto.length}
          </Box>
        </Tooltip>
      )}
    </Box>
  )
}
