import { useEffect, useRef, useState, type FormEvent } from 'react'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import Link from '@mui/material/Link'
import MenuItem from '@mui/material/MenuItem'
import Snackbar from '@mui/material/Snackbar'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useTheme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import CloseRounded from '@mui/icons-material/CloseRounded'
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded'
import MailOutlineRounded from '@mui/icons-material/MailOutlineRounded'
import WhatsApp from '@mui/icons-material/WhatsApp'
import { useAuth } from '../../auth/context/AuthContext'
import { escucharMisGrupos } from '../../grupos/grupoService'
import type { Grupo } from '../../grupos/modelo'
import {
  ErrorLista,
  anadirInvitado,
  cambiarEnlace,
  escucharMisInvitados,
  obtenerOCrearEnlace,
  type DatosParaEnlace,
} from '../../invitaciones/invitacionService'
import {
  MAX_INVITADOS,
  enlaceInvitacion,
  errorAlAnadir,
  normalizarCorreo,
  urlCorreo,
  urlWhatsApp,
  type Invitado,
} from '../../invitaciones/modelo'
import { copiarAlPortapapeles } from '../../invitaciones/portapapeles'
import type { PerfilProfesional } from '../../perfilProfesional/modelo'
import { escucharPerfil } from '../../perfilProfesional/perfilService'
import { PuntoGrupo } from '../oyentes/grupos/ChipGrupo'

// Mismo lenguaje que Ayuda y Soporte: etiquetas en versalitas y párrafos grises.
const etiquetaSx = {
  display: 'block',
  fontSize: 12,
  fontWeight: 500,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: 'text.secondary',
  mb: 1,
} as const

const parrafoSx = {
  typography: 'body2',
  lineHeight: 1.65,
  color: 'text.secondary',
  m: 0,
} as const

const datosDe = (perfil: PerfilProfesional | null): DatosParaEnlace => ({
  nombre: perfil?.nombre ?? '',
  frase: perfil?.frase ?? '',
  fotoPrincipalId: perfil?.fotoPrincipalId ?? null,
})

/**
 * Ventana «Invitar oyente» (botón de la página Oyentes y botón del enlace
 * de la barra derecha). Añadir un Gmail (y, si quiere, a un grupo) y el
 * enlace para compartir. La primera vez que se abre, crea el enlace del
 * profesional; después, siempre el mismo (hasta «Cambiar enlace»). La lista
 * de Gmails está en la página Oyentes.
 */
function DialogoInvitar({
  abierto,
  onCerrar,
}: {
  abierto: boolean
  onCerrar: () => void
}) {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const theme = useTheme()
  const pantallaCompleta = useMediaQuery(theme.breakpoints.down('sm'))
  // undefined: aún no ha llegado; null: no tiene perfil todavía.
  const [perfil, setPerfil] = useState<PerfilProfesional | null | undefined>(undefined)
  const [token, setToken] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const [intento, setIntento] = useState(0)
  const [aviso, setAviso] = useState<string | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [cambiando, setCambiando] = useState(false)
  const [lista, setLista] = useState<Invitado[] | null>(null)
  const [grupos, setGrupos] = useState<Grupo[]>([])
  const pedido = useRef(-1)

  useEffect(() => {
    if (!uid || !abierto) return
    return escucharPerfil(uid, setPerfil, () => setPerfil(null))
  }, [uid, abierto])

  // Una sola vez por intento: el enlace que ya tiene o uno nuevo.
  useEffect(() => {
    if (!uid || !abierto || perfil === undefined || pedido.current === intento) return
    pedido.current = intento
    setError(false)
    obtenerOCrearEnlace(uid, datosDe(perfil))
      .then(setToken)
      .catch(() => setError(true))
  }, [uid, abierto, perfil, intento])

  // La lista (para no repetir correos y la cuenta) y los grupos.
  useEffect(() => {
    if (!uid || !abierto) return
    const parar = [
      escucharMisInvitados(uid, setLista, () => setLista(null)),
      escucharMisGrupos(uid, setGrupos, () => setGrupos([])),
    ]
    return () => parar.forEach((p) => p())
  }, [uid, abierto])

  const copiar = async () => {
    if (!token) return
    const ok = await copiarAlPortapapeles(enlaceInvitacion(token))
    setAviso(ok ? 'Enlace copiado' : 'No se pudo copiar. Selecciona el enlace y cópialo.')
  }

  const cambiar = async () => {
    if (!uid || !token) return
    setCambiando(true)
    try {
      setToken(await cambiarEnlace(uid, token, datosDe(perfil ?? null)))
      setAviso('Enlace cambiado. El anterior ya no funciona.')
    } catch {
      setAviso('No se pudo cambiar el enlace. Inténtalo de nuevo.')
    } finally {
      setCambiando(false)
      setConfirmar(false)
    }
  }

  /** Devuelve el error que enseñar en el campo, o null si se añadió. */
  const anadir = async (correo: string, grupo: string | null): Promise<string | null> => {
    if (!uid) return null
    const problema = errorAlAnadir(correo, (lista ?? []).map((i) => i.correo))
    if (problema) return problema
    try {
      await anadirInvitado(uid, correo, grupo ? [grupo] : [])
      setAviso('Gmail añadido')
      return null
    } catch (e) {
      if (e instanceof ErrorLista) return e.message
      // El aviso es genérico; el error real (código y mensaje), en la consola.
      console.error('No se pudo añadir el Gmail a la lista', e)
      return 'No se pudo añadir. Revisa tu conexión e inténtalo de nuevo.'
    }
  }

  return (
    <>
      <Dialog
        open={abierto}
        onClose={onCerrar}
        fullScreen={pantallaCompleta}
        maxWidth="sm"
        fullWidth
        aria-labelledby="invitar-titulo"
      >
        <DialogTitle
          id="invitar-titulo"
          sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 1.5 }}
        >
          <Box component="span" sx={{ flex: 1 }}>
            Invitar oyente
          </Box>
          <IconButton aria-label="Cerrar" onClick={onCerrar} sx={{ color: 'text.secondary' }}>
            <CloseRounded />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ pb: 3 }}>
          {error ? (
            <Alert
              severity="error"
              action={
                <Button color="inherit" size="small" onClick={() => setIntento((n) => n + 1)}>
                  Reintentar
                </Button>
              }
            >
              No se pudo preparar tu enlace. Revisa tu conexión.
            </Alert>
          ) : !token ? (
            <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}>
              <CircularProgress aria-label="Preparando tu enlace" />
            </Box>
          ) : (
            <VistaInvitar
              enlace={enlaceInvitacion(token)}
              cuantos={lista?.length ?? null}
              grupos={grupos}
              onAnadir={anadir}
              onCopiar={() => void copiar()}
              onCambiar={() => setConfirmar(true)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmar}
        onClose={() => !cambiando && setConfirmar(false)}
        aria-labelledby="cambiar-enlace-titulo"
        aria-describedby="cambiar-enlace-texto"
      >
        <DialogTitle id="cambiar-enlace-titulo">¿Cambiar tu enlace?</DialogTitle>
        <DialogContent>
          <DialogContentText id="cambiar-enlace-texto">
            Se creará un enlace nuevo y el actual dejará de funcionar al
            momento. Tu lista de Gmails no cambia: quien ya tiene acceso lo
            sigue teniendo.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmar(false)} disabled={cambiando}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            onClick={() => void cambiar()}
            disabled={cambiando}
            sx={{ borderRadius: 999, px: 2.5 }}
          >
            {cambiando ? 'Cambiando…' : 'Cambiar enlace'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={aviso !== null}
        autoHideDuration={3000}
        onClose={() => setAviso(null)}
        message={aviso}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </>
  )
}

/** Añadir un Gmail: campo, botón, su error debajo y, si quiere, un grupo. */
function AnadirGmail({
  grupos,
  onAnadir,
}: {
  grupos: readonly Grupo[]
  onAnadir: (correo: string, grupo: string | null) => Promise<string | null>
}) {
  const [correo, setCorreo] = useState('')
  const [grupo, setGrupo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (enviando) return
    setEnviando(true)
    const problema = await onAnadir(correo, grupo || null)
    setEnviando(false)
    setError(problema)
    if (!problema) setCorreo('')
  }

  return (
    <Box component="form" noValidate onSubmit={(e) => void enviar(e)}>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
        <TextField
          size="small"
          type="email"
          placeholder="nombre@gmail.com"
          value={correo}
          onChange={(e) => {
            setCorreo(e.target.value)
            if (error) setError(null)
          }}
          error={!!error}
          helperText={error ?? ' '}
          autoComplete="off"
          autoFocus
          sx={{ flex: 1, minWidth: 0 }}
          slotProps={{
            htmlInput: { 'aria-label': 'Gmail de tu cliente', inputMode: 'email', autoCapitalize: 'none', spellCheck: false },
            formHelperText: { sx: { mx: 0.5 } },
          }}
        />
        <Button
          type="submit"
          variant="contained"
          disableElevation
          disabled={enviando || !normalizarCorreo(correo)}
          sx={{ borderRadius: 999, px: 2.25, height: 40, flexShrink: 0 }}
        >
          {enviando ? 'Añadiendo…' : 'Añadir'}
        </Button>
      </Box>
      {grupos.length > 0 && (
        <TextField
          select
          size="small"
          label="Añadir también a un grupo (opcional)"
          value={grupo}
          onChange={(e) => setGrupo(e.target.value)}
          fullWidth
          sx={{ mt: 0.5 }}
        >
          <MenuItem value="">
            <em>Ningún grupo</em>
          </MenuItem>
          {grupos.map((g) => (
            <MenuItem key={g.id} value={g.id}>
              <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
                <PuntoGrupo color={g.color} />
                {g.nombre}
              </Box>
            </MenuItem>
          ))}
        </TextField>
      )}
    </Box>
  )
}

/** El contenido de la ventana con el enlace ya listo (sin Firebase: se prueba solo). */
export function VistaInvitar({
  enlace,
  cuantos,
  grupos,
  onAnadir,
  onCopiar,
  onCambiar,
}: {
  enlace: string
  /** Correos que ya tiene en su lista (null mientras carga). */
  cuantos: number | null
  grupos: readonly Grupo[]
  onAnadir: (correo: string, grupo: string | null) => Promise<string | null>
  onCopiar: () => void
  onCambiar: () => void
}) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box>
        <Typography sx={{ ...parrafoSx, mb: 2 }}>
          Añade el Gmail de cada cliente. Cuando entre en NeuroAudio con ese
          Gmail, por tu enlace o directamente, tendrá acceso a tu contenido al
          momento.
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 1 }}>
          <Typography component="h3" sx={etiquetaSx}>
            Gmail de tu cliente
          </Typography>
          {cuantos !== null && (
            <Typography sx={{ fontSize: 12, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
              {cuantos} de {MAX_INVITADOS}
            </Typography>
          )}
        </Box>
        <AnadirGmail grupos={grupos} onAnadir={onAnadir} />
      </Box>

      <Box sx={{ pt: 2.5, borderTop: 1, borderColor: 'divider' }}>
        <Box component="span" id="invitar-enlace-etiqueta" sx={etiquetaSx}>
          Tu enlace
        </Box>
        <Box
          aria-labelledby="invitar-enlace-etiqueta"
          sx={{
            px: 1.75,
            py: 1.25,
            borderRadius: 2,
            border: 1,
            borderColor: 'divider',
            bgcolor: 'pro.hover',
            fontSize: 14,
            lineHeight: 1.5,
            color: 'text.primary',
            overflowWrap: 'anywhere',
            userSelect: 'all',
          }}
        >
          {enlace}
        </Box>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr 1fr', sm: '1.3fr 1fr 1fr' },
            gap: 1.25,
            mt: 1.5,
          }}
        >
          <Button
            variant="contained"
            disableElevation
            startIcon={<ContentCopyRounded />}
            onClick={onCopiar}
            sx={{ borderRadius: 999, gridColumn: { xs: '1 / -1', sm: 'auto' } }}
          >
            Copiar enlace
          </Button>
          <Button
            variant="outlined"
            component="a"
            href={urlWhatsApp(enlace)}
            target="_blank"
            rel="noopener noreferrer"
            startIcon={<WhatsApp />}
            sx={{ borderRadius: 999 }}
          >
            WhatsApp
          </Button>
          <Button
            variant="outlined"
            component="a"
            href={urlCorreo(enlace)}
            startIcon={<MailOutlineRounded />}
            sx={{ borderRadius: 999 }}
          >
            Correo
          </Button>
        </Box>
        <Typography sx={{ ...parrafoSx, mt: 2 }}>
          ¿Tu enlace ha llegado a quien no debía? Crea uno nuevo; el anterior
          dejará de funcionar.{' '}
          <Link
            component="button"
            type="button"
            onClick={onCambiar}
            underline="hover"
            sx={{ fontSize: 14, fontWeight: 500, verticalAlign: 'baseline' }}
          >
            Cambiar enlace
          </Link>
        </Typography>
      </Box>
    </Box>
  )
}

export default DialogoInvitar
