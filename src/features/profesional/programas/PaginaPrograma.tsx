import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import Paper from '@mui/material/Paper'
import Snackbar from '@mui/material/Snackbar'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded'
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded'
import EditOutlined from '@mui/icons-material/EditOutlined'
import AddRounded from '@mui/icons-material/AddRounded'
import CloseRounded from '@mui/icons-material/CloseRounded'
import PublishRounded from '@mui/icons-material/PublishRounded'
import UnpublishedOutlined from '@mui/icons-material/UnpublishedOutlined'
import { formatTime } from '../../library/utils/formatTime'
import { etiquetaOyente } from '../../perfilProfesional/modelo'
import {
  LIMITES_PROGRAMA,
  textoRitmo,
  type AccesoPrograma,
  type ProgramaProfesional,
} from '../../programasProfesional/modelo'
import type { DatosDeAccesos } from '../../programasProfesional/accesos'
import { guardarConAccesos } from '../../programasProfesional/escribirConAccesos'
import {
  cambioParaPrograma,
  paraQuienDePrograma,
  type ParaQuien,
} from '../../programasProfesional/paraQuien'
import type { Operacion } from '../../programasProfesional/planEscritura'
import { operacionCambiarPrograma } from '../../programasProfesional/programaService'
import { ChipsGrupos } from '../oyentes/grupos/ChipGrupo'
import { useAccesos } from '../listas/ContextoAccesos'
import { EtiquetaParaQuien, SelectorParaQuien } from '../paraQuien/ParaQuien'
import { animacionEntrada } from '../theme/movimiento'
import DialogoPrograma from './DialogoPrograma'
import SelectorPersonas from './SelectorPersonas'
import { useDatosProgramas, type DatosProgramas } from './useDatosProgramas'

const formatoFecha = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const APERTURA = {
  libre: 'Libre: todos los pasos abiertos desde el principio.',
  orden: 'En orden: el siguiente paso se abre al completar el anterior.',
  calendario:
    'Por calendario: se abre un paso según el ritmo, desde el día en que cada persona lo recibe.',
} as const

const personasTexto = (n: number) => (n === 1 ? '1 persona' : `${n} personas`)

type Confirmacion = 'borrador' | 'borrar' | { quitar: AccesoPrograma } | null

/**
 * Un programa (/profesional/listas/programas/:programaId): sus datos y
 * pasos (editables, salvo para quién es), publicar o pasar a borrador,
 * borrar y, en uno privado, sus personas («+ Añadir persona» y quitar).
 * El progreso de cada persona no se muestra (llegará con Estadísticas).
 */
function PaginaPrograma({ uid }: { uid: string }) {
  const datos = useDatosProgramas(uid)
  const { accesos: datosAccesos, grupos } = useAccesos()
  const [cambiandoPara, setCambiandoPara] = useState(false)
  const { programaId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [aviso, setAviso] = useState<string | null>(
    (location.state as { aviso?: string } | null)?.aviso ?? null,
  )
  const [editando, setEditando] = useState(false)
  const [anadiendo, setAnadiendo] = useState(false)
  const [confirmar, setConfirmar] = useState<Confirmacion>(null)
  const [ocupado, setOcupado] = useState(false)

  const programa = datos.programas?.find((p) => p.id === programaId)
  const accesos = datos.accesosPorPrograma.get(programaId) ?? []
  const volver = () => navigate('/profesional/listas/programas')

  if (datos.error) {
    return (
      <Alert severity="error">
        No se pudo cargar el programa. Revisa tu conexión y vuelve a entrar.
      </Alert>
    )
  }
  if (!datos.programas || !datos.biblioteca || !datos.oyentes || !datosAccesos) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}>
        <CircularProgress aria-label="Cargando programa" />
      </Box>
    )
  }
  if (!programa) {
    return (
      <Alert
        severity="info"
        action={
          <Button color="inherit" size="small" onClick={volver}>
            Volver
          </Button>
        }
      >
        Este programa ya no existe.
      </Alert>
    )
  }

  const publicado = programa.estado === 'publicado'
  const paraQuien = paraQuienDePrograma(programa, datosAccesos.accesos)
  const quienes =
    programa.para === 'todos' ? 'Tus oyentes' : 'Quienes lo tienen'

  /**
   * Guarda un cambio del programa junto con quién oye cada audio, en la
   * misma escritura (si no cabe, primero se quita y después se da).
   */
  const guardar = (cambio: {
    principal: Operacion[]
    quitan?: Operacion[]
    dan?: Operacion[]
    despues: Parameters<typeof guardarConAccesos>[2]['despues']
  }) => guardarConAccesos(uid, datosAccesos, cambio)

  const conPrograma = (
    cambios: Partial<ProgramaProfesional>,
  ): DatosDeAccesos['programas'] =>
    datosAccesos.programas.map((p) =>
      p.id === programa.id ? { ...p, ...cambios } : p,
    )

  /** Cambia para quién es (también para quitar o añadir personas). */
  const cambiarPara = async (nuevo: ParaQuien) => {
    const para = cambioParaPrograma(
      uid,
      programa,
      paraQuien,
      nuevo,
      datosAccesos.accesos,
    )
    await guardar({
      principal: [operacionCambiarPrograma(programa, { para: para.campos })],
      quitan: para.quitan,
      dan: para.dan,
      despues: {
        programas: conPrograma({ para: para.campos.para, grupos: para.campos.grupos }),
        accesos: para.accesos as AccesoPrograma[],
      },
    })
  }

  const ejecutar = async (accion: () => Promise<void>, error: string) => {
    setOcupado(true)
    try {
      await accion()
    } catch {
      setAviso(error)
    } finally {
      setOcupado(false)
      setConfirmar(null)
    }
  }

  const publicar = () =>
    ejecutar(async () => {
      await guardar({
        principal: [operacionCambiarPrograma(programa, { estado: 'publicado' })],
        despues: { programas: conPrograma({ estado: 'publicado' }) },
      })
      setAviso(
        programa.para === 'todos'
          ? 'Programa publicado. Ya lo ven tus oyentes con vínculo activo.'
          : paraQuien.grupos.length === 0 && accesos.length === 0
            ? 'Programa publicado. Elige para quién es para que lo vean.'
            : 'Programa publicado. Ya lo ven las personas para quienes es.',
      )
    }, 'No se pudo publicar. Inténtalo de nuevo.')

  const aBorrador = () =>
    ejecutar(async () => {
      await guardar({
        principal: [operacionCambiarPrograma(programa, { estado: 'borrador' })],
        despues: { programas: conPrograma({ estado: 'borrador' }) },
      })
      setAviso('Programa en borrador. Nadie lo ve hasta que lo publiques.')
    }, 'No se pudo pasar a borrador. Inténtalo de nuevo.')

  const borrar = () =>
    ejecutar(async () => {
      await guardar({
        principal: [{ tipo: 'delete', ruta: `programasProfesional/${programa.id}` }],
        quitan: accesos.map((a) => ({
          tipo: 'delete' as const,
          ruta: `accesosPrograma/${a.id}`,
        })),
        despues: {
          programas: datosAccesos.programas.filter((p) => p.id !== programa.id),
          accesos: datosAccesos.accesos.filter((a) => a.programaId !== programa.id),
        },
      })
      navigate('/profesional/listas/programas', {
        state: { aviso: `«${programa.titulo}» borrado.` },
      })
    }, 'No se pudo borrar el programa. Inténtalo de nuevo.')

  const quitar = (acceso: AccesoPrograma) =>
    ejecutar(async () => {
      await cambiarPara({
        ...paraQuien,
        personas: paraQuien.personas.filter((u) => u !== acceso.oyenteUid),
      })
      setAviso(`Se lo has quitado a ${nombre(acceso.oyenteUid)}. Ya no lo ve.`)
    }, 'No se pudo quitar. Inténtalo de nuevo.')

  const porUid = new Map(datos.oyentes.map((o) => [o.oyenteUid, o]))
  const nombre = (oyenteUid: string) =>
    etiquetaOyente(porUid.get(oyenteUid) ?? { oyenteUid, nombre: '' })
  const porId = new Map(datos.biblioteca.map((a) => [a.id, a]))

  return (
    <Box component="section" aria-labelledby="programa-nombre">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
        <Tooltip title="Volver a tus programas">
          <IconButton aria-label="Volver a tus programas" onClick={volver}>
            <ArrowBackRounded />
          </IconButton>
        </Tooltip>
        <Typography
          id="programa-nombre"
          variant="h5"
          component="h1"
          sx={{ fontWeight: 400, minWidth: 0 }}
          noWrap
        >
          {programa.titulo}
        </Typography>
      </Box>

      <Box
        sx={[
          { display: 'flex', gap: 0.75, flexWrap: 'wrap', mb: 2 },
          animacionEntrada({ retardo: 40 }),
        ]}
      >
        <Chip
          size="small"
          label={publicado ? 'Publicado' : 'Borrador'}
          color={publicado ? 'success' : 'default'}
          variant={publicado ? 'filled' : 'outlined'}
        />
        <EtiquetaParaQuien paraQuien={paraQuien} grupos={grupos} />
        <Chip
          size="small"
          variant="outlined"
          label={textoRitmo(programa.ritmo, programa.ritmoDias)}
        />
      </Box>

      {programa.descripcion && (
        <Typography sx={{ whiteSpace: 'pre-line', mb: 1.5 }}>
          {programa.descripcion}
        </Typography>
      )}
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
        {APERTURA[programa.apertura]}
      </Typography>

      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 3 }}>
        <Button
          variant="outlined"
          startIcon={<EditOutlined />}
          onClick={() => setEditando(true)}
          disabled={ocupado}
        >
          Editar
        </Button>
        {publicado ? (
          <Button
            variant="outlined"
            startIcon={<UnpublishedOutlined />}
            onClick={() => setConfirmar('borrador')}
            disabled={ocupado}
          >
            Pasar a borrador
          </Button>
        ) : (
          <Tooltip
            title={
              programa.pasos.length === 0
                ? 'Añade al menos un audio para publicarlo.'
                : ''
            }
          >
            <span>
              <Button
                variant="contained"
                startIcon={<PublishRounded />}
                onClick={() => void publicar()}
                disabled={ocupado || programa.pasos.length === 0}
              >
                Publicar
              </Button>
            </span>
          </Tooltip>
        )}
        <Box sx={{ flex: 1 }} />
        <Button
          color="error"
          startIcon={<DeleteOutlineRounded />}
          onClick={() => setConfirmar('borrar')}
          disabled={ocupado}
        >
          Borrar
        </Button>
      </Box>

      <Typography variant="subtitle1" component="h2" sx={{ mb: 1 }}>
        Pasos ({programa.pasos.length})
      </Typography>
      {programa.pasos.length === 0 ? (
        <Paper
          variant="outlined"
          sx={{ py: 4, px: 2, textAlign: 'center', mb: 3 }}
        >
          <Typography color="text.secondary">
            Aún no tiene audios. Añádelos con «Editar».
          </Typography>
        </Paper>
      ) : (
        <Paper
          variant="outlined"
          component="ol"
          aria-label="Pasos del programa, en orden"
          sx={{ listStyle: 'none', m: 0, mb: 3, p: 0, overflow: 'hidden' }}
        >
          {programa.pasos.map((id, indice) => {
            const audio = porId.get(id)
            return (
              <Box
                component="li"
                key={id}
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
                  alignItems: 'center',
                  gap: 1.5,
                  px: 2,
                  py: 1.25,
                  borderTop: indice === 0 ? 'none' : '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ minWidth: 20, fontVariantNumeric: 'tabular-nums' }}
                >
                  {indice + 1}
                </Typography>
                <Typography
                  sx={{ fontWeight: 500 }}
                  color={audio ? 'text.primary' : 'text.secondary'}
                  noWrap
                >
                  {audio?.titulo ?? 'Audio borrado de Biblioteca'}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {audio ? formatTime(audio.duracionSegundos) : ''}
                </Typography>
              </Box>
            )
          })}
        </Paper>
      )}

      {/* Quién lo tiene: «Dentro de «…»». */}
      <Paper variant="outlined" sx={{ px: { xs: 2, sm: 2.5 }, py: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexWrap: 'wrap' }}>
          <Typography
            variant="h6"
            component="h2"
            sx={{ fontWeight: 400, fontSize: 18, flex: 1 }}
          >
            Dentro de «{programa.titulo}»
          </Typography>
          <Button
            size="small"
            startIcon={<EditOutlined />}
            onClick={() => setCambiandoPara(true)}
            disabled={ocupado}
          >
            Cambiar para quién es
          </Button>
        </Box>
        {programa.para !== 'todos' && paraQuien.grupos.length > 0 && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
            <Typography variant="body2" color="text.secondary">
              Sus grupos:
            </Typography>
            <ChipsGrupos ids={paraQuien.grupos} grupos={grupos} max={10} />
          </Box>
        )}
        {programa.para === 'todos' ? (
          <Typography variant="body2" color="text.secondary">
            Lo ven todos tus oyentes con vínculo activo (
            {personasTexto(
              datos.oyentes.filter((o) => o.estado === 'activo').length,
            )}{' '}
            ahora), también los que lleguen después, cada uno desde el paso 1.
          </Typography>
        ) : (
          <PersonasDelPrograma
            accesos={accesos}
            nombre={nombre}
            enPausa={(u) => porUid.get(u)?.estado !== 'activo'}
            inactiva={(u) => porUid.get(u)?.estado === 'inactivo'}
            ocupado={ocupado}
            onAnadir={() => setAnadiendo(true)}
            onQuitar={(acceso) => setConfirmar({ quitar: acceso })}
            lleno={accesos.length >= LIMITES_PROGRAMA.personas}
          />
        )}
      </Paper>

      {cambiandoPara && (
        <DialogoParaQuien
          titulo={programa.titulo}
          inicial={paraQuien}
          grupos={grupos}
          oyentes={datos.oyentes}
          onGuardar={async (nuevo) => {
            await cambiarPara(nuevo)
            setAviso('Guardado. Ya lo ven solo las personas para quienes es.')
          }}
          onCerrar={() => setCambiandoPara(false)}
        />
      )}

      {editando && (
        <DialogoPrograma
          datos={datos}
          programa={programa}
          onCerrar={(resultado) => {
            setEditando(false)
            if (resultado) setAviso(resultado.mensaje)
          }}
        />
      )}

      {anadiendo && (
        <DialogoAnadirPersonas
          datos={datos}
          programa={programa}
          accesos={accesos}
          nombre={nombre}
          onDar={(uids) =>
            cambiarPara({ ...paraQuien, personas: [...paraQuien.personas, ...uids] })
          }
          onCerrar={(mensaje) => {
            setAnadiendo(false)
            if (mensaje) setAviso(mensaje)
          }}
        />
      )}

      <Dialog
        open={confirmar !== null}
        onClose={() => !ocupado && setConfirmar(null)}
        aria-labelledby="confirmar-programa-titulo"
      >
        <DialogTitle id="confirmar-programa-titulo">
          {confirmar === 'borrar'
            ? '¿Borrar este programa?'
            : confirmar === 'borrador'
              ? '¿Pasar a borrador?'
              : '¿Quitar a esta persona?'}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            {confirmar === 'borrar'
              ? `Vas a borrar «${programa.titulo}». ${programa.para === 'todos' ? 'Tus oyentes lo perderán' : accesos.length === 0 ? 'Nadie lo tiene todavía' : `${quienes} lo perderán`}. No se puede deshacer.`
              : confirmar === 'borrador'
                ? `${quienes} ${programa.para === 'algunos' && accesos.length === 1 ? 'dejará' : 'dejarán'} de verlo hasta que lo vuelvas a publicar. Su progreso se conserva.`
                : confirmar && typeof confirmar === 'object'
                  ? `${nombre(confirmar.quitar.oyenteUid)} dejará de ver «${programa.titulo}». Si se lo vuelves a dar, conserva lo que ya completó.`
                  : ''}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmar(null)} disabled={ocupado}>
            Cancelar
          </Button>
          <Button
            color={confirmar === 'borrador' ? 'primary' : 'error'}
            variant="contained"
            disabled={ocupado}
            onClick={() => {
              if (confirmar === 'borrar') void borrar()
              else if (confirmar === 'borrador') void aBorrador()
              else if (confirmar) void quitar(confirmar.quitar)
            }}
          >
            {confirmar === 'borrar'
              ? 'Borrar'
              : confirmar === 'borrador'
                ? 'Pasar a borrador'
                : 'Quitar'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={aviso !== null}
        autoHideDuration={4000}
        onClose={() => setAviso(null)}
        message={aviso}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Box>
  )
}

function PersonasDelPrograma({
  accesos,
  nombre,
  enPausa,
  inactiva,
  ocupado,
  lleno,
  onAnadir,
  onQuitar,
}: {
  accesos: AccesoPrograma[]
  nombre: (oyenteUid: string) => string
  enPausa: (oyenteUid: string) => boolean
  /** Quitada de la lista de Gmails (sin acceso, como en pausa). */
  inactiva: (oyenteUid: string) => boolean
  ocupado: boolean
  lleno: boolean
  onAnadir: () => void
  onQuitar: (acceso: AccesoPrograma) => void
}) {
  const ordenados = [...accesos].sort((a, b) =>
    nombre(a.oyenteUid).localeCompare(nombre(b.oyenteUid), 'es'),
  )
  return (
    <>
      {ordenados.length === 0 ? (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ py: 1.5, borderBottom: 1, borderColor: 'divider' }}
        >
          Aún no se lo has dado a nadie.
        </Typography>
      ) : (
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {ordenados.map((a) => (
            <Box
              component="li"
              key={a.id}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                py: 1,
                borderBottom: 1,
                borderColor: 'divider',
              }}
            >
              <Box
                sx={{
                  minWidth: 0,
                  flex: 1,
                  display: 'flex',
                  gap: 1,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                }}
              >
                <Typography>{nombre(a.oyenteUid)}</Typography>
                {enPausa(a.oyenteUid) && (
                  <Chip
                    size="small"
                    color="warning"
                    variant="outlined"
                    label={
                      inactiva(a.oyenteUid)
                        ? 'Ya no está en tu lista: no lo ve'
                        : 'Vínculo en pausa: no lo ve'
                    }
                  />
                )}
              </Box>
              {a.creadoEn && (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ flexShrink: 0, display: { xs: 'none', sm: 'block' } }}
                >
                  Desde el {formatoFecha.format(a.creadoEn)}
                </Typography>
              )}
              <IconButton
                size="small"
                onClick={() => onQuitar(a)}
                disabled={ocupado}
                aria-label={`Quitar a ${nombre(a.oyenteUid)}`}
              >
                <CloseRounded fontSize="small" />
              </IconButton>
            </Box>
          ))}
        </Box>
      )}
      <Box sx={{ py: 1, borderBottom: 1, borderColor: 'divider' }}>
        <Tooltip
          title={
            lleno
              ? `Un programa puede tener ${LIMITES_PROGRAMA.personas} personas como mucho.`
              : ''
          }
        >
          <span>
            <Button
              startIcon={<AddRounded />}
              onClick={onAnadir}
              disabled={ocupado || lleno}
              sx={{ ml: -1 }}
            >
              Añadir persona
            </Button>
          </span>
        </Tooltip>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
        Si entra alguien nuevo, lo añades aquí: no hace falta crear otro
        programa.
      </Typography>
    </>
  )
}

function DialogoAnadirPersonas({
  datos,
  programa,
  accesos,
  nombre,
  onCerrar,
  onDar,
}: {
  datos: DatosProgramas
  programa: ProgramaProfesional
  accesos: AccesoPrograma[]
  nombre: (oyenteUid: string) => string
  onCerrar: (mensaje?: string) => void
  onDar: (oyenteUids: string[]) => Promise<void>
}) {
  const theme = useTheme()
  const pantallaCompleta = useMediaQuery(theme.breakpoints.down('sm'))
  const [elegidos, setElegidos] = useState<string[]>([])
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ya = useMemo(() => new Set(accesos.map((a) => a.oyenteUid)), [accesos])

  const dar = async () => {
    setGuardando(true)
    setError(null)
    try {
      try {
        await onDar(elegidos)
      } catch {
        setError(
          `No se pudo dar a ${elegidos.map(nombre).join(', ')}. Comprueba que su vínculo sigue activo e inténtalo de nuevo.`,
        )
        setGuardando(false)
        return
      }
      const n = elegidos.length
      onCerrar(
        programa.estado === 'publicado'
          ? n === 1
            ? `${nombre(elegidos[0])} ya tiene el programa.`
            : `${n} personas ya tienen el programa.`
          : `${n === 1 ? 'Añadida 1 persona' : `Añadidas ${n} personas`}. Lo verán cuando lo publiques.`,
      )
    } catch {
      setError('No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.')
      setGuardando(false)
    }
  }

  return (
    <Dialog
      open
      onClose={() => !guardando && onCerrar()}
      fullScreen={pantallaCompleta}
      maxWidth="sm"
      fullWidth
      aria-labelledby="anadir-personas-titulo"
    >
      <DialogTitle id="anadir-personas-titulo">
        Añadir personas a «{programa.titulo}»
      </DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Cada persona empieza desde el paso 1 el día que se lo das.
        </Typography>
        {datos.oyentes && (
          <SelectorPersonas
            oyentes={datos.oyentes}
            excluir={ya}
            elegidos={elegidos}
            onCambiar={setElegidos}
            maximo={LIMITES_PROGRAMA.personas - accesos.length}
            deshabilitado={guardando}
          />
        )}
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={() => onCerrar()} disabled={guardando}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          onClick={() => void dar()}
          disabled={elegidos.length === 0 || guardando}
          startIcon={
            guardando ? (
              <CircularProgress size={16} color="inherit" />
            ) : undefined
          }
        >
          {elegidos.length > 0 ? `Añadir (${elegidos.length})` : 'Añadir'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

/** «Cambiar para quién es»: todos, o sus grupos y personas. */
function DialogoParaQuien({
  titulo,
  inicial,
  grupos,
  oyentes,
  onGuardar,
  onCerrar,
}: {
  titulo: string
  inicial: ParaQuien
  grupos: Parameters<typeof SelectorParaQuien>[0]['grupos']
  oyentes: Parameters<typeof SelectorParaQuien>[0]['oyentes']
  onGuardar: (nuevo: ParaQuien) => Promise<void>
  onCerrar: () => void
}) {
  const theme = useTheme()
  const pantallaCompleta = useMediaQuery(theme.breakpoints.down('sm'))
  const [valor, setValor] = useState<ParaQuien>(inicial)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const guardar = async () => {
    setGuardando(true)
    setError(null)
    try {
      await onGuardar(valor)
      onCerrar()
    } catch {
      setError(
        'No se pudo guardar. Comprueba que las personas nuevas tienen el vínculo activo e inténtalo de nuevo.',
      )
      setGuardando(false)
    }
  }

  return (
    <Dialog
      open
      onClose={() => !guardando && onCerrar()}
      fullScreen={pantallaCompleta}
      maxWidth="sm"
      fullWidth
      aria-labelledby="para-quien-titulo"
    >
      <DialogTitle id="para-quien-titulo" sx={{ overflowWrap: 'anywhere' }}>
        Para quién es «{titulo}»
      </DialogTitle>
      <DialogContent dividers>
        <SelectorParaQuien
          valor={valor}
          onCambiar={setValor}
          grupos={grupos}
          oyentes={oyentes}
          maximoPersonas={LIMITES_PROGRAMA.personas}
          deshabilitado={guardando}
          textoTodos="Lo ven todos tus oyentes con vínculo activo, también los que lleguen después, cada uno desde el paso 1."
        />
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
        <Button
          variant="contained"
          sx={{ borderRadius: 999, px: 3 }}
          onClick={() => void guardar()}
          disabled={guardando}
          startIcon={
            guardando ? <CircularProgress size={16} color="inherit" /> : undefined
          }
        >
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default PaginaPrograma
