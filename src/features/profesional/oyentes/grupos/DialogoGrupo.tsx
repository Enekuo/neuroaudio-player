import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useTheme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import CheckRounded from '@mui/icons-material/CheckRounded'
import {
  COLORES_GRUPO,
  LIMITES_GRUPO,
  NOMBRE_COLOR,
  TONOS_GRUPO,
  errorGrupo,
  type ColorGrupo,
  type DatosGrupo,
  type Grupo,
} from '../../../grupos/modelo'

/**
 * Crear o editar un grupo: nombre, descripción opcional y color.
 * `onGuardar` devuelve el error que enseñar, o null si se guardó.
 */
function DialogoGrupo({
  grupo,
  onGuardar,
  onCerrar,
}: {
  /** Sin grupo: uno nuevo. */
  grupo?: Grupo
  onGuardar: (datos: DatosGrupo) => Promise<string | null>
  onCerrar: () => void
}) {
  const theme = useTheme()
  const pantallaCompleta = useMediaQuery(theme.breakpoints.down('sm'))
  const [nombre, setNombre] = useState(grupo?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(grupo?.descripcion ?? '')
  const [color, setColor] = useState<ColorGrupo>(grupo?.color ?? 'azul')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const esNuevo = !grupo

  const guardar = async () => {
    const datos = { nombre, descripcion, color }
    const problema = errorGrupo(datos)
    if (problema) {
      setError(problema)
      return
    }
    setGuardando(true)
    const fallo = await onGuardar(datos)
    setGuardando(false)
    if (fallo) setError(fallo)
    else onCerrar()
  }

  return (
    <Dialog
      open
      onClose={() => !guardando && onCerrar()}
      fullScreen={pantallaCompleta}
      maxWidth="xs"
      fullWidth
      aria-labelledby="grupo-titulo"
    >
      <DialogTitle id="grupo-titulo">
        {esNuevo ? 'Crear grupo' : 'Editar grupo'}
      </DialogTitle>
      <DialogContent>
        <Box
          component="form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void guardar()
          }}
          sx={{ display: 'grid', gap: 2.5, pt: 1 }}
        >
          <TextField
            label="Nombre"
            value={nombre}
            onChange={(e) => {
              setNombre(e.target.value)
              setError(null)
            }}
            autoFocus
            required
            placeholder="Ej.: Taller de enero"
            helperText={`${nombre.length}/${LIMITES_GRUPO.nombre}`}
            slotProps={{
              htmlInput: { maxLength: LIMITES_GRUPO.nombre },
              formHelperText: { sx: { textAlign: 'right', mx: 0.5 } },
            }}
          />
          <TextField
            label="Descripción (opcional)"
            value={descripcion}
            onChange={(e) => {
              setDescripcion(e.target.value)
              setError(null)
            }}
            multiline
            minRows={2}
            maxRows={5}
            placeholder="Solo la ves tú"
            helperText={`${descripcion.length}/${LIMITES_GRUPO.descripcion}`}
            slotProps={{
              htmlInput: { maxLength: LIMITES_GRUPO.descripcion },
              formHelperText: { sx: { textAlign: 'right', mx: 0.5 } },
            }}
          />
          <Box>
            <Typography
              id="grupo-color"
              variant="body2"
              color="text.secondary"
              sx={{ mb: 1 }}
            >
              Color
            </Typography>
            <Box
              role="radiogroup"
              aria-labelledby="grupo-color"
              sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}
            >
              {COLORES_GRUPO.map((c) => {
                const tono = TONOS_GRUPO[c][theme.palette.mode]
                const elegido = c === color
                return (
                  <Box
                    key={c}
                    component="button"
                    type="button"
                    role="radio"
                    aria-checked={elegido}
                    aria-label={NOMBRE_COLOR[c]}
                    title={NOMBRE_COLOR[c]}
                    onClick={() => setColor(c)}
                    sx={{
                      width: 36,
                      height: 36,
                      p: 0,
                      border: 0,
                      borderRadius: '50%',
                      cursor: 'pointer',
                      display: 'grid',
                      placeItems: 'center',
                      bgcolor: tono.punto,
                      color: theme.palette.mode === 'dark' ? '#202124' : '#fff',
                      boxShadow: elegido
                        ? `0 0 0 2px ${theme.palette.background.paper}, 0 0 0 4px ${tono.punto}`
                        : 'none',
                      transition: 'box-shadow 150ms ease, transform 150ms ease',
                      '@media (hover: hover) and (pointer: fine)': {
                        '&:hover': { transform: 'scale(1.08)' },
                      },
                      '&:focus-visible': {
                        outline: '2px solid',
                        outlineColor: 'primary.main',
                        outlineOffset: 4,
                      },
                    }}
                  >
                    {elegido && <CheckRounded sx={{ fontSize: 20 }} />}
                  </Box>
                )
              })}
            </Box>
          </Box>
          {error && <Alert severity="error">{error}</Alert>}
          {/* Enter en el nombre guarda. */}
          <button type="submit" hidden />
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onCerrar} disabled={guardando}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          disableElevation
          sx={{ borderRadius: 999, px: 3 }}
          onClick={() => void guardar()}
          disabled={guardando || !nombre.trim()}
          startIcon={
            guardando ? <CircularProgress size={16} color="inherit" /> : undefined
          }
        >
          {esNuevo ? 'Crear grupo' : 'Guardar cambios'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default DialogoGrupo
