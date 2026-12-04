import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import Snackbar from '@mui/material/Snackbar'
import { escucharMisEnvios } from '../../audiosProfesional/audioProfesionalService'
import type { EnvioAudio } from '../../audiosProfesional/modelo'
import { escucharMisGrupos } from '../../grupos/grupoService'
import type { Grupo } from '../../grupos/modelo'
import {
  ErrorLista,
  cambiarGruposDeInvitado,
  escucharMisInvitados,
  quitarInvitado,
} from '../../invitaciones/invitacionService'
import type { Invitado } from '../../invitaciones/modelo'
import type { OyenteDelProfesional } from '../../perfilProfesional/modelo'
import {
  cambiarEstadoVinculo,
  escucharMisOyentesVigentes,
} from '../../perfilProfesional/perfilService'
import DialogoGruposDePersona from './grupos/DialogoGruposDePersona'
import { personasDeLaLista, type Persona } from './personas'

type Datos = {
  uid: string
  /** null mientras cargan. */
  invitados: Invitado[] | null
  /** Sus vínculos activos y en pausa (los inactivos no están en su lista). */
  oyentes: OyenteDelProfesional[] | null
  grupos: Grupo[] | null
  envios: EnvioAudio[] | null
  personas: Persona[] | null
  error: boolean
  reintentar: () => void
  /** Acciones de una persona (con su confirmación y su aviso). */
  cambiarGrupos: (p: Persona) => void
  pedirQuitar: (p: Persona) => void
  pedirPausar: (p: Persona) => void
  reanudar: (p: Persona) => void
  avisar: (texto: string) => void
}

const Contexto = createContext<Datos | null>(null)

/** Los datos de la página «Oyentes» (lista, vínculos, grupos y envíos). */
export function useDatosOyentes() {
  const datos = useContext(Contexto)
  if (!datos) throw new Error('useDatosOyentes fuera de ProveedorDatosOyentes')
  return datos
}

/**
 * Escucha una sola vez lo que comparten las pestañas, la ficha y los grupos,
 * y pinta las ventanas de las acciones de una persona.
 */
export function ProveedorDatosOyentes({
  uid,
  children,
}: {
  uid: string
  children: ReactNode
}) {
  const navigate = useNavigate()
  const [intento, setIntento] = useState(0)
  const [invitados, setInvitados] = useState<Invitado[] | null>(null)
  const [oyentes, setOyentes] = useState<OyenteDelProfesional[] | null>(null)
  const [grupos, setGrupos] = useState<Grupo[] | null>(null)
  const [envios, setEnvios] = useState<EnvioAudio[] | null>(null)
  const [error, setError] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [eligiendoGrupos, setEligiendoGrupos] = useState<Persona | null>(null)
  const [quitando, setQuitando] = useState<Persona | null>(null)
  const [pausando, setPausando] = useState<Persona | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    setError(false)
    const fallo = () => setError(true)
    const parar = [
      escucharMisInvitados(uid, setInvitados, fallo),
      escucharMisOyentesVigentes(uid, setOyentes, fallo),
      escucharMisGrupos(uid, setGrupos, fallo),
      escucharMisEnvios(uid, setEnvios, fallo),
    ]
    return () => parar.forEach((p) => p())
  }, [uid, intento])

  const personas = useMemo(
    () => (invitados && oyentes ? personasDeLaLista(invitados, oyentes) : null),
    [invitados, oyentes],
  )

  const guardarGrupos = async (p: Persona, ids: string[]) => {
    if (!p.invitado) return 'Esta persona no está en tu lista de Gmails.'
    try {
      await cambiarGruposDeInvitado(uid, p.invitado.correo, ids)
      setAviso(`Grupos de ${p.nombre} guardados`)
      return null
    } catch (e) {
      if (e instanceof ErrorLista) return e.message
      console.error('No se pudieron cambiar los grupos', e)
      return 'No se pudieron guardar los grupos. Inténtalo de nuevo.'
    }
  }

  const quitar = async () => {
    if (!quitando?.invitado) return
    setOcupado(true)
    try {
      await quitarInvitado(uid, quitando.invitado.correo)
      setAviso(`${quitando.correo} ya no está en tu lista`)
    } catch (e) {
      console.error('No se pudo quitar el Gmail de la lista', e)
      setAviso('No se pudo quitar. Inténtalo de nuevo.')
    } finally {
      setOcupado(false)
      setQuitando(null)
    }
  }

  const cambiarEstado = async (p: Persona, estado: 'activo' | 'pausado') => {
    if (!p.oyente) return
    setOcupado(true)
    try {
      await cambiarEstadoVinculo(uid, p.oyente.oyenteUid, estado)
      setAviso(
        estado === 'pausado'
          ? `${p.nombre} está en pausa. Ya no ve tus audios.`
          : `El vínculo con ${p.nombre} vuelve a estar activo. Ya ve tus audios otra vez.`,
      )
    } catch {
      setAviso('No se pudo cambiar el estado. Inténtalo de nuevo.')
    } finally {
      setOcupado(false)
      setPausando(null)
    }
  }

  const avisar = useCallback((texto: string) => setAviso(texto), [])
  const reintentar = useCallback(() => setIntento((n) => n + 1), [])

  const valor: Datos = {
    uid,
    invitados,
    oyentes,
    grupos,
    envios,
    personas,
    error,
    reintentar,
    cambiarGrupos: setEligiendoGrupos,
    pedirQuitar: setQuitando,
    pedirPausar: setPausando,
    reanudar: (p) => void cambiarEstado(p, 'activo'),
    avisar,
  }

  return (
    <Contexto.Provider value={valor}>
      {children}

      {eligiendoGrupos && grupos && (
        <DialogoGruposDePersona
          nombre={eligiendoGrupos.nombre}
          grupos={grupos}
          actuales={eligiendoGrupos.grupos}
          onGuardar={(ids) => guardarGrupos(eligiendoGrupos, ids)}
          onCerrar={() => setEligiendoGrupos(null)}
          onCrearGrupo={() => {
            setEligiendoGrupos(null)
            navigate('/profesional/oyentes/grupos')
          }}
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
        open={pausando !== null}
        onClose={() => !ocupado && setPausando(null)}
        aria-labelledby="pausar-lista-titulo"
      >
        <DialogTitle id="pausar-lista-titulo" sx={{ overflowWrap: 'anywhere' }}>
          ¿Pausar a {pausando?.nombre}?
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            Dejará de ver tus audios (los generales, los de Biblioteca y los
            hechos para esta persona) hasta que reanudes su vínculo. No se borra
            nada: al reanudar, lo vuelve a ver todo.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPausando(null)} disabled={ocupado}>
            Cancelar
          </Button>
          <Button
            color="warning"
            variant="contained"
            onClick={() => pausando && void cambiarEstado(pausando, 'pausado')}
            disabled={ocupado}
            startIcon={
              ocupado ? <CircularProgress size={16} color="inherit" /> : undefined
            }
          >
            Pausar
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={aviso !== null}
        autoHideDuration={4000}
        onClose={() => setAviso(null)}
        message={aviso}
      />
    </Contexto.Provider>
  )
}
