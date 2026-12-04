import Chip from '@mui/material/Chip'
import { TEXTO_ESTADO, type EstadoPersona } from './personas'

const COLOR_ESTADO: Record<EstadoPersona, 'success' | 'default' | 'warning'> = {
  activo: 'success',
  pendiente: 'default',
  pausado: 'warning',
}

/** El estado de una persona de la lista, como en el resto del panel. */
function ChipEstado({ estado }: { estado: EstadoPersona }) {
  return (
    <Chip
      size="small"
      label={TEXTO_ESTADO[estado]}
      color={COLOR_ESTADO[estado]}
      variant="outlined"
    />
  )
}

export default ChipEstado
