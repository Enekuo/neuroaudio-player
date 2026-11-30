import { useCallback, useEffect, useId, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import '../../styles/invitacion.css'
import {
  BotonCuenta,
  EnlacesLegales,
  Escalon,
  PantallaCuenta,
} from '../cuenta/componentes'
import { crearCuentaOyente, entrarConGoogle, leerCuenta } from '../cuenta/cuentaService'
import { RUTA_APP, RUTA_PANEL, esCancelacionDeGoogle } from '../cuenta/recorridos'
import { useCuenta } from '../cuenta/useCuenta'
import { avisarNuevosAccesos } from './avisosDeAcceso'
import {
  activarMisAccesos,
  descargarFotoInvitacion,
  leerEnlacePublico,
  leerVinculo,
} from './invitacionService'
import {
  esTokenValido,
  inicialesDe,
  nombreVisible,
  recorridoInvitacion,
  type AccionesInvitacion,
  type EnlacePublico,
  type EstadoInvitacion,
} from './modelo'

type Carga =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  | { tipo: 'listo'; enlace: EnlacePublico | null }

/**
 * /i/{token}: la página que ve el cliente al abrir el enlace de invitación
 * de un profesional. Se ve también sin sesión (solo nombre, frase y foto del
 * profesional: la copia pública del enlace). Al entrar (o si ya tenía
 * sesión), si su correo está en la lista del profesional, tiene acceso a su
 * contenido al momento; si no, entra como oyente normal.
 */
function InvitacionPage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const { uid, email, cuenta, cargando: cargandoCuenta } = useCuenta()
  const [carga, setCarga] = useState<Carga>({ tipo: 'cargando' })
  const [intento, setIntento] = useState(0)
  const [foto, setFoto] = useState<string | null>(null)
  // Situación de quien tiene sesión y cuenta con el profesional del enlace.
  const [estadoSesion, setEstadoSesion] = useState<{
    uid: string
    estado: EstadoInvitacion
  } | null>(null)
  // Resultado de pulsar el botón: manda sobre lo demás.
  const [resultado, setResultado] = useState<EstadoInvitacion | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // La copia pública del enlace (sin sesión vale igual).
  useEffect(() => {
    if (!esTokenValido(token)) {
      setCarga({ tipo: 'listo', enlace: null })
      return
    }
    let vigente = true
    setCarga({ tipo: 'cargando' })
    leerEnlacePublico(token)
      .then((enlace) => vigente && setCarga({ tipo: 'listo', enlace }))
      .catch(() => vigente && setCarga({ tipo: 'error' }))
    return () => {
      vigente = false
    }
  }, [token, intento])

  const enlace = carga.tipo === 'listo' ? carga.enlace : null

  // Su foto, si tiene (si no se puede, las iniciales).
  useEffect(() => {
    if (!enlace?.foto) return
    let vigente = true
    let url: string | null = null
    descargarFotoInvitacion(token)
      .then((u) => {
        url = u
        if (vigente) setFoto(u)
        else URL.revokeObjectURL(u)
      })
      .catch(() => {})
    return () => {
      vigente = false
      if (url) URL.revokeObjectURL(url)
      setFoto(null)
    }
  }, [token, enlace?.foto])

  const acciones = useCallback(
    (e: EnlacePublico): AccionesInvitacion => ({
      entrar: async () => (await entrarConGoogle()).uid,
      leerCuenta,
      crearOyente: crearCuentaOyente,
      activarAccesos: async () => {
        const nuevos = await activarMisAccesos()
        // Aquí la propia página ya dice que tiene acceso: el aviso de la
        // app no hace falta para este profesional.
        avisarNuevosAccesos(nuevos.filter((p) => p !== e.profesionalUid))
      },
      leerVinculo: (u) => leerVinculo(e.profesionalUid, u),
    }),
    [],
  )

  // Con sesión y cuenta: se mira al momento (y se activa su acceso si está
  // en la lista). Sin cuenta, espera al botón (hay que aceptar los términos).
  useEffect(() => {
    if (!uid || !enlace || enviando || cargandoCuenta || cuenta === null) return
    let vigente = true
    recorridoInvitacion(acciones(enlace), enlace, uid)
      .then((estado) => vigente && setEstadoSesion({ uid, estado }))
      .catch(() => vigente && setEstadoSesion({ uid, estado: 'fueraDeLista' }))
    return () => {
      vigente = false
    }
  }, [uid, enlace, enviando, cargandoCuenta, cuenta, acciones])

  const continuar = useCallback(async () => {
    if (!enlace || enviando) return
    setEnviando(true)
    setError(null)
    try {
      setResultado(await recorridoInvitacion(acciones(enlace), enlace, uid))
    } catch (e) {
      if (!esCancelacionDeGoogle(e)) {
        setError('No se pudo entrar. Revisa tu conexión e inténtalo de nuevo.')
      }
    } finally {
      setEnviando(false)
    }
  }, [enlace, enviando, uid, acciones])

  let estado: EstadoInvitacion | 'cargando'
  if (carga.tipo !== 'listo' || (cargandoCuenta && !enviando)) estado = 'cargando'
  else if (resultado) estado = resultado
  else if (!enlace) estado = 'inactivo'
  else if (!uid || cuenta === null) estado = 'entrar'
  else if (estadoSesion?.uid === uid) estado = estadoSesion.estado
  else estado = 'cargando'

  if (carga.tipo === 'error') {
    return (
      <PantallaCuenta etiqueta="Invitación a NeuroAudio">
        <Escalon i={0}>
          <div className="invitacion__estado">
            <p className="registro__alerta" role="alert">
              No se pudo abrir la invitación. Revisa tu conexión.
            </p>
            <BotonCuenta google={false} onClick={() => setIntento((n) => n + 1)}>
              Reintentar
            </BotonCuenta>
          </div>
        </Escalon>
      </PantallaCuenta>
    )
  }

  return (
    <VistaInvitacion
      estado={estado}
      enlace={enlace}
      foto={foto}
      conSesion={!!uid}
      correo={email}
      enviando={enviando}
      error={error}
      onContinuar={() => void continuar()}
      onIr={(ruta) => navigate(ruta)}
    />
  )
}

function IconoCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  )
}

function IconoEnlace() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1.5 1.5" />
      <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1.5-1.5" />
    </svg>
  )
}

/** Lo que se ve en cada estado (sin Firebase: se prueba solo). */
export function VistaInvitacion({
  estado,
  enlace,
  foto,
  conSesion,
  correo,
  enviando,
  error,
  onContinuar,
  onIr,
}: {
  estado: EstadoInvitacion | 'cargando'
  enlace: EnlacePublico | null
  foto: string | null
  /** Con sesión pero sin cuenta: se continúa sin volver a pedir Google. */
  conSesion: boolean
  /** El correo con el que ha entrado (para «fuera de la lista»). */
  correo: string | null
  enviando: boolean
  error: string | null
  onContinuar: () => void
  onIr: (ruta: string) => void
}) {
  const idNota = useId()
  const nombre = enlace ? nombreVisible(enlace) : ''

  if (estado === 'inactivo' || (!enlace && estado !== 'cargando')) {
    return (
      <PantallaCuenta etiqueta="Invitación a NeuroAudio">
        <Escalon i={0}>
          <div className="invitacion__estado">
            <span className="invitacion__icono invitacion__icono--neutro">
              <IconoEnlace />
            </span>
            <h1 className="invitacion__estado-titulo">
              Este enlace ya no está activo.
            </h1>
            <p className="invitacion__estado-texto">Pide a tu profesional uno nuevo.</p>
          </div>
        </Escalon>
      </PantallaCuenta>
    )
  }

  const cabecera = (
    <Escalon i={0}>
      <div className="invitacion">
        {enlace ? (
          <div className="invitacion__avatar" aria-hidden="true">
            {foto ? <img src={foto} alt="" /> : inicialesDe(enlace.nombre)}
          </div>
        ) : (
          <div className="invitacion__esqueleto" aria-hidden="true" />
        )}
        <p className="invitacion__antetitulo">Te invita a NeuroAudio</p>
        <h1 className="invitacion__nombre">{enlace ? nombre : ' '}</h1>
        {enlace?.frase.trim() && (
          <p className="invitacion__frase">«{enlace.frase.trim()}»</p>
        )}
      </div>
    </Escalon>
  )

  let cuerpo = null
  if (estado === 'entrar') {
    cuerpo = (
      <div className="invitacion__acciones">
        {error && <p className="registro__alerta" role="alert">{error}</p>}
        <BotonCuenta
          google={!conSesion}
          onClick={onContinuar}
          cargando={enviando}
          describedBy={idNota}
        >
          {conSesion ? 'Continuar' : 'Continuar con Google'}
        </BotonCuenta>
        <p className="registro__nota">
          Entra con el Gmail que le has dado a {nombre}. Si aún no tienes
          cuenta, crearemos tu cuenta de oyente.
        </p>
        <p id={idNota} className="registro__nota">
          Al continuar, aceptas <EnlacesLegales />, y confirmas que eres mayor de edad.
        </p>
      </div>
    )
  } else if (estado !== 'cargando') {
    const final = {
      vinculado: {
        icono: 'ok',
        titulo: `Ya tienes acceso a los audios de ${nombre}.`,
        texto: '',
        boton: 'Ir a NeuroAudio',
        ruta: RUTA_APP,
      },
      pausado: {
        icono: 'neutro',
        titulo: `Ya estás conectado con ${nombre}.`,
        texto: '',
        boton: 'Ir a NeuroAudio',
        ruta: RUTA_APP,
      },
      propio: {
        icono: 'neutro',
        titulo: 'Este es tu enlace de invitación.',
        texto: '',
        boton: 'Ir a tu panel',
        ruta: RUTA_PANEL,
      },
      fueraDeLista: {
        icono: 'neutro',
        titulo: `Tu correo aún no está en la lista de ${nombre}.`,
        texto: `${correo ? `Has entrado con ${correo}. ` : ''}Pídele que lo añada y tendrás acceso al momento. Mientras tanto, ya puedes entrar en NeuroAudio.`,
        boton: 'Ir a NeuroAudio',
        ruta: RUTA_APP,
      },
    }[estado]
    cuerpo = (
      <div className="invitacion__acciones">
        <div className="invitacion__estado" role="status">
          <span
            className={`invitacion__icono${final.icono === 'neutro' ? ' invitacion__icono--neutro' : ''}`}
          >
            {final.icono === 'ok' ? <IconoCheck /> : <IconoEnlace />}
          </span>
          <h2 className="invitacion__estado-titulo">{final.titulo}</h2>
          {final.texto && <p className="invitacion__estado-texto">{final.texto}</p>}
          <BotonCuenta google={false} onClick={() => onIr(final.ruta)}>
            {final.boton}
          </BotonCuenta>
        </div>
      </div>
    )
  }

  return (
    <PantallaCuenta etiqueta={enlace ? `Invitación de ${nombre}` : 'Invitación a NeuroAudio'}>
      {cabecera}
      {cuerpo && (
        <Escalon i={1} key={estado}>
          <div className="invitacion">{cuerpo}</div>
        </Escalon>
      )}
    </PantallaCuenta>
  )
}

export default InvitacionPage
