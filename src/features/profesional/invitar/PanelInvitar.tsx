import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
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
import Snackbar from '@mui/material/Snackbar'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { alpha } from '@mui/material/styles'
import CloseRounded from '@mui/icons-material/CloseRounded'
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded'
import LinkRounded from '@mui/icons-material/LinkRounded'
import MailOutlineRounded from '@mui/icons-material/MailOutlineRounded'
import WhatsApp from '@mui/icons-material/WhatsApp'
import { useAuth } from '../../auth/context/AuthContext'
import {
  ErrorLista,
  anadirInvitado,
  cambiarEnlace,
  escucharMisInvitados,
  obtenerOCrearEnlace,
  quitarInvitado,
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
import { animacionEntrada } from '../theme/movimiento'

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

export const PASOS_INVITAR = [
  'Añade el Gmail de tu cliente.',
  'Compártele tu enlace.',
  'Al entrar con ese Gmail, ya escucha tus audios.',
] as const

const datosDe = (perfil: PerfilProfesional | null): DatosParaEnlace => ({
  nombre: perfil?.nombre ?? '',
  frase: perfil?.frase ?? '',
  fotoPrincipalId: perfil?.fotoPrincipalId ?? null,
})

/**
 * Panel «Invitar» de la barra de utilidades. La primera vez que se abre,
 * crea el enlace del profesional; después, siempre el mismo (hasta que lo
 * cambie con «Cambiar enlace»). Aquí añade y quita los Gmails de sus
 * clientes: quien entra con uno de la lista tiene acceso al momento.
 */
function PanelInvitar() {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  // undefined: aún no ha llegado; null: no tiene perfil todavía.
  const [perfil, setPerfil] = useState<PerfilProfesional | null | undefined>(undefined)
  const [token, setToken] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const [intento, setIntento] = useState(0)
  const [aviso, setAviso] = useState<string | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [cambiando, setCambiando] = useState(false)
  const [lista, setLista] = useState<Invitado[] | null>(null)
  const [errorLista, setErrorLista] = useState(false)
  const [quitando, setQuitando] = useState<Invitado | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const pedido = useRef(-1)

  useEffect(() => {
    if (!uid) return
    return escucharPerfil(uid, setPerfil, () => setPerfil(null))
  }, [uid])

  // Una sola vez por intento: el enlace que ya tiene o uno nuevo.
  useEffect(() => {
    if (!uid || perfil === undefined || pedido.current === intento) return
    pedido.current = intento
    setError(false)
    obtenerOCrearEnlace(uid, datosDe(perfil))
      .then(setToken)
      .catch(() => setError(true))
  }, [uid, perfil, intento])

  // La lista, cuando ya hay enlace (lleva la cuenta de correos).
  useEffect(() => {
    if (!uid || !token) return
    setErrorLista(false)
    return escucharMisInvitados(uid, setLista, () => setErrorLista(true))
  }, [uid, token, intento])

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
  const anadir = async (correo: string): Promise<string | null> => {
    if (!uid) return null
    const problema = errorAlAnadir(correo, (lista ?? []).map((i) => i.correo))
    if (problema) return problema
    try {
      await anadirInvitado(uid, correo)
      setAviso('Gmail añadido')
      return null
    } catch (e) {
      if (e instanceof ErrorLista) return e.message
      // El aviso es genérico; el error real (código y mensaje), en la consola.
      console.error('No se pudo añadir el Gmail a la lista', e)
      return 'No se pudo añadir. Revisa tu conexión e inténtalo de nuevo.'
    }
  }

  const quitar = async () => {
    if (!uid || !quitando) return
    setOcupado(true)
    try {
      await quitarInvitado(uid, quitando.correo)
      setAviso('Gmail quitado')
    } catch (e) {
      console.error('No se pudo quitar el Gmail de la lista', e)
      setAviso('No se pudo quitar. Inténtalo de nuevo.')
    } finally {
      setOcupado(false)
      setQuitando(null)
    }
  }

  return (
    <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
      {error ? (
        <Box sx={{ p: 3 }}>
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
        </Box>
      ) : !token ? (
        <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}>
          <CircularProgress aria-label="Preparando tu enlace" />
        </Box>
      ) : (
        <VistaInvitar
          enlace={enlaceInvitacion(token)}
          lista={lista}
          errorLista={errorLista}
          onReintentarLista={() => setIntento((n) => n + 1)}
          onAnadir={anadir}
          onQuitar={setQuitando}
          onCopiar={() => void copiar()}
          onCambiar={() => setConfirmar(true)}
        />
      )}

      <Dialog
        open={quitando !== null}
        onClose={() => !ocupado && setQuitando(null)}
        aria-labelledby="quitar-gmail-titulo"
        aria-describedby="quitar-gmail-texto"
      >
        <DialogTitle id="quitar-gmail-titulo" sx={{ overflowWrap: 'anywhere' }}>
          ¿Quitar {quitando?.correo}?
        </DialogTitle>
        <DialogContent>
          <DialogContentText id="quitar-gmail-texto">
            Dejará de tener acceso a tu contenido al momento y seguirá en
            NeuroAudio como oyente. Si lo vuelves a añadir, lo recupera.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setQuitando(null)} disabled={ocupado}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            color="error"
            disableElevation
            onClick={() => void quitar()}
            disabled={ocupado}
            sx={{ borderRadius: 999, px: 2.5 }}
          >
            {ocupado ? 'Quitando…' : 'Quitar'}
          </Button>
        </DialogActions>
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
    </Box>
  )
}

function Bloque({ i, children }: { i: number; children: ReactNode }) {
  return (
    <Box sx={animacionEntrada({ retardo: 40 + i * 50, duracion: 260, distancia: 6 })}>
      {children}
    </Box>
  )
}

/** Añadir un Gmail: campo, botón y su error debajo. */
function AnadirGmail({ onAnadir }: { onAnadir: (correo: string) => Promise<string | null> }) {
  const [correo, setCorreo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (enviando) return
    setEnviando(true)
    const problema = await onAnadir(correo)
    setEnviando(false)
    setError(problema)
    if (!problema) setCorreo('')
  }

  return (
    <Box component="form" noValidate onSubmit={(e) => void enviar(e)} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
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
  )
}

/** El contenido del panel con el enlace ya listo (sin Firebase: se prueba solo). */
export function VistaInvitar({
  enlace,
  lista,
  errorLista,
  onReintentarLista,
  onAnadir,
  onQuitar,
  onCopiar,
  onCambiar,
}: {
  enlace: string
  /** null mientras carga. */
  lista: Invitado[] | null
  errorLista: boolean
  onReintentarLista: () => void
  onAnadir: (correo: string) => Promise<string | null>
  onQuitar: (invitado: Invitado) => void
  onCopiar: () => void
  onCambiar: () => void
}) {
  return (
    <Box sx={{ px: 3, pt: 3, pb: 4, display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Bloque i={0}>
        <Box
          sx={{
            p: 2.5,
            borderRadius: 3,
            display: 'flex',
            gap: 2,
            alignItems: 'flex-start',
            bgcolor: (t) => alpha(t.palette.primary.main, t.palette.mode === 'dark' ? 0.14 : 0.07),
            border: 1,
            borderColor: (t) => alpha(t.palette.primary.main, t.palette.mode === 'dark' ? 0.3 : 0.16),
          }}
        >
          <Box
            aria-hidden="true"
            sx={{
              width: 40,
              height: 40,
              flexShrink: 0,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              bgcolor: 'primary.light',
              color: 'primary.dark',
            }}
          >
            <LinkRounded sx={{ fontSize: 22 }} />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography component="h3" sx={{ fontSize: 16, fontWeight: 500, color: 'text.primary' }}>
              Tus clientes, con acceso al momento
            </Typography>
            <Typography sx={{ ...parrafoSx, mt: 0.5 }}>
              Añade el Gmail de cada cliente. Cuando entre en NeuroAudio con
              ese Gmail, por tu enlace o directamente, tendrá acceso a tu
              contenido al momento.
            </Typography>
          </Box>
        </Box>
      </Bloque>

      <Bloque i={1}>
        <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 1 }}>
          <Typography component="h3" id="invitar-lista-etiqueta" sx={etiquetaSx}>
            Gmails con acceso
          </Typography>
          {lista && (
            <Typography sx={{ fontSize: 12, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
              {lista.length} de {MAX_INVITADOS}
            </Typography>
          )}
        </Box>
        <AnadirGmail onAnadir={onAnadir} />
        {errorLista ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={onReintentarLista}>
                Reintentar
              </Button>
            }
          >
            No se pudo cargar tu lista.
          </Alert>
        ) : !lista ? (
          <Box sx={{ display: 'grid', placeItems: 'center', py: 3 }}>
            <CircularProgress size={24} aria-label="Cargando tu lista" />
          </Box>
        ) : lista.length === 0 ? (
          <Typography sx={{ ...parrafoSx, py: 1 }}>
            Aún no has añadido ningún Gmail.
          </Typography>
        ) : (
          <Box
            component="ul"
            aria-labelledby="invitar-lista-etiqueta"
            sx={{
              listStyle: 'none',
              m: 0,
              p: 0,
              border: 1,
              borderColor: 'divider',
              borderRadius: 2,
              overflow: 'hidden',
            }}
          >
            {lista.map((i, n) => (
              <Box
                component="li"
                key={i.correo}
                sx={[
                  {
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    pl: 1.75,
                    pr: 0.75,
                    py: 0.75,
                    borderTop: n === 0 ? 'none' : '1px solid',
                    borderColor: 'divider',
                  },
                  animacionEntrada({ duracion: 220, distancia: 4 }),
                ]}
              >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography sx={{ fontSize: 14, color: 'text.primary', overflowWrap: 'anywhere' }}>
                    {i.correo}
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: i.oyenteUid ? 'success.main' : 'text.secondary' }}>
                    {i.oyenteUid ? 'Ya ha entrado' : 'Aún no ha entrado'}
                  </Typography>
                </Box>
                <Tooltip title="Quitar">
                  <IconButton
                    size="small"
                    aria-label={`Quitar ${i.correo}`}
                    onClick={() => onQuitar(i)}
                    sx={{ color: 'text.secondary' }}
                  >
                    <CloseRounded fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            ))}
          </Box>
        )}
      </Bloque>

      <Bloque i={2}>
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
        <Button
          fullWidth
          variant="contained"
          disableElevation
          startIcon={<ContentCopyRounded />}
          onClick={onCopiar}
          sx={{ mt: 1.5, borderRadius: 999, py: 1.1 }}
        >
          Copiar enlace
        </Button>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25, mt: 1.25 }}>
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
      </Bloque>

      <Bloque i={3}>
        <Typography component="h3" sx={etiquetaSx}>
          Cómo funciona
        </Typography>
        <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.5 }}>
          {PASOS_INVITAR.map((paso, i) => (
            <Box component="li" key={paso} sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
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
              <Typography sx={{ ...parrafoSx, color: 'text.primary', pt: 0.25 }}>{paso}</Typography>
            </Box>
          ))}
        </Box>
      </Bloque>

      <Bloque i={4}>
        <Box sx={{ pt: 2.5, borderTop: 1, borderColor: 'divider' }}>
          <Typography sx={parrafoSx}>
            ¿Tu enlace ha llegado a quien no debía? Crea uno nuevo; el anterior
            dejará de funcionar.
          </Typography>
          <Link
            component="button"
            type="button"
            onClick={onCambiar}
            underline="hover"
            sx={{ mt: 1, fontSize: 14, fontWeight: 500 }}
          >
            Cambiar enlace
          </Link>
        </Box>
      </Bloque>
    </Box>
  )
}

export default PanelInvitar
