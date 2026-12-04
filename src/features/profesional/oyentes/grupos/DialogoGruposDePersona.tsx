import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import FormControlLabel from '@mui/material/FormControlLabel'
import Typography from '@mui/material/Typography'
import {
  MAX_GRUPOS_POR_PERSONA,
  type Grupo,
} from '../../../grupos/modelo'
import { PuntoGrupo } from './ChipGrupo'

/**
 * «Cambiar grupos» de una persona: marca sus grupos (como mucho
 * MAX_GRUPOS_POR_PERSONA). `onGuardar` devuelve el error que enseñar, o
 * null si se guardó.
 */
function DialogoGruposDePersona({
  nombre,
  grupos,
  actuales,
  onGuardar,
  onCerrar,
  onCrearGrupo,
}: {
  nombre: string
  grupos: readonly Grupo[]
  actuales: readonly string[]
  onGuardar: (grupos: string[]) => Promise<string | null>
  onCerrar: () => void
  /** Sin grupos todavía: lleva a crear el primero. */
  onCrearGrupo: () => void
}) {
  // Solo los que existen (un id de un grupo ya eliminado no se enseña).
  const [elegidos, setElegidos] = useState<string[]>(
    actuales.filter((id) => grupos.some((g) => g.id === id)),
  )
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const lleno = elegidos.length >= MAX_GRUPOS_POR_PERSONA

  const alternar = (id: string) =>
    setElegidos((e) => (e.includes(id) ? e.filter((g) => g !== id) : [...e, id]))

  const guardar = async () => {
    setGuardando(true)
    const fallo = await onGuardar(elegidos)
    setGuardando(false)
    if (fallo) setError(fallo)
    else onCerrar()
  }

  return (
    <Dialog
      open
      onClose={() => !guardando && onCerrar()}
      maxWidth="xs"
      fullWidth
      aria-labelledby="grupos-persona-titulo"
    >
      <DialogTitle id="grupos-persona-titulo" sx={{ overflowWrap: 'anywhere' }}>
        Grupos de {nombre}
      </DialogTitle>
      <DialogContent>
        {grupos.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            Todavía no tienes grupos. Crea uno en la pestaña «Grupos».
          </Typography>
        ) : (
          <>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Verá lo de estos grupos mientras su vínculo esté activo. Como
              mucho {MAX_GRUPOS_POR_PERSONA}.
            </Typography>
            <Box sx={{ display: 'grid' }}>
              {grupos.map((g) => {
                const marcado = elegidos.includes(g.id)
                return (
                  <FormControlLabel
                    key={g.id}
                    control={
                      <Checkbox
                        checked={marcado}
                        disabled={!marcado && lleno}
                        onChange={() => alternar(g.id)}
                      />
                    }
                    label={
                      <Box
                        component="span"
                        sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, minWidth: 0 }}
                      >
                        <PuntoGrupo color={g.color} />
                        <Box component="span" sx={{ overflowWrap: 'anywhere' }}>
                          {g.nombre}
                        </Box>
                      </Box>
                    }
                    sx={{ mr: 0 }}
                  />
                )
              })}
            </Box>
            {lleno && (
              <Typography variant="caption" color="text.secondary">
                Ya está en {MAX_GRUPOS_POR_PERSONA} grupos, el máximo.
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
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onCerrar} disabled={guardando}>
          Cancelar
        </Button>
        {grupos.length === 0 ? (
          <Button
            variant="contained"
            disableElevation
            sx={{ borderRadius: 999, px: 3 }}
            onClick={onCrearGrupo}
          >
            Ir a Grupos
          </Button>
        ) : (
          <Button
            variant="contained"
            disableElevation
            sx={{ borderRadius: 999, px: 3 }}
            onClick={() => void guardar()}
            disabled={guardando}
            startIcon={
              guardando ? <CircularProgress size={16} color="inherit" /> : undefined
            }
          >
            Guardar
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}

export default DialogoGruposDePersona
