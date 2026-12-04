import { useEffect, useMemo, useState } from 'react'
import { Link as EnlaceRouter, useParams } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Avatar from '@mui/material/Avatar'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import Paper from '@mui/material/Paper'
import Snackbar from '@mui/material/Snackbar'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import AddRounded from '@mui/icons-material/AddRounded'
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded'
import FileUploadOutlined from '@mui/icons-material/FileUploadOutlined'
import {
  borrarAudio,
  escucharMisAudiosPersonales,
} from '../../audiosProfesional/audioProfesionalService'
import { MAX_NOTA_ENVIO, type AudioProfesional } from '../../audiosProfesional/modelo'
import PortadaAudio from '../../audiosProfesional/PortadaAudio'
import {
  audiosDePersona,
  vuelveAEstar,
  type AudioDePersona,
} from '../../audiosProfesional/paraUnaPersona'
import { escucharMisInvitados } from '../../invitaciones/invitacionService'
import {
  cambiarNota,
  enviarConNota,
  retirarAudio,
} from '../../audiosProfesional/paraUnaPersonaService'
import {
  etiquetaOyente,
  type OyenteDelProfesional,
} from '../../perfilProfesional/modelo'
import { escucharPerfil } from '../../perfilProfesional/perfilService'
import { useAccesos } from '../listas/ContextoAccesos'
import DialogoElegirAudios from '../oyentes/DialogoElegirAudios'
import { formatoFecha } from '../oyentes/formato'
import { animacionEntrada } from '../theme/movimiento'
import DialogoAudio from './DialogoAudio'
import { AccionesInactiva } from './PersonasInactivas'

/**
 * La tarjeta de una persona en «Para una persona»
 * (/profesional/audios/personas/{uid}): solo sus audios, cada uno con su
 * nota, y dos botones: «Añadir desde Biblioteca» y «Subir audio». Lo que se
 * sube aquí se guarda también en la Biblioteca como «Hecho para» ella. Sus
 * audios nunca van a listas ni programas: nadie más los ve.
 */
function PaginaPersona({ uid }: { uid: string }) {
  const { oyenteUid = '' } = useParams()
  const { accesos, error } = useAccesos()
  const [personales, setPersonales] = useState<AudioProfesional[] | null>(null)
  const [fotoPrincipalId, setFotoPrincipalId] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [eligiendo, setEligiendo] = useState(false)
  const [subiendo, setSubiendo] = useState(false)
  const [nota, setNota] = useState('')
  const [editandoNota, setEditandoNota] = useState<AudioDePersona | null>(null)
  const [quitando, setQuitando] = useState<AudioDePersona | null>(null)
  const [editandoAntiguo, setEditandoAntiguo] = useState<AudioProfesional | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [correos, setCorreos] = useState<Set<string>>(new Set())
  useEffect(
    () =>
      escucharMisInvitados(
        uid,
        (lista) => setCorreos(new Set(lista.map((i) => i.correo))),
        () => setCorreos(new Set()),
      ),
    [uid],
  )

  useEffect(() => escucharMisAudiosPersonales(uid, setPersonales, () => setPersonales([])), [uid])
  useEffect(
    () => escucharPerfil(uid, (p) => setFotoPrincipalId(p?.fotoPrincipalId ?? null)),
    [uid],
  )

  const oyente = (accesos?.vinculos as OyenteDelProfesional[] | undefined)?.find(
    (o) => o.oyenteUid === oyenteUid,
  )
  const suyos = useMemo(
    () =>
      accesos && personales
        ? audiosDePersona(oyenteUid, {
            envios: accesos.envios,
            biblioteca: accesos.biblioteca,
            personales,
          })
        : null,
    [accesos, personales, oyenteUid],
  )

  if (error) {
    return (
      <Box>
        <Volver />
        <Alert severity="error">No se pudieron cargar sus audios. Revisa tu conexión.</Alert>
      </Box>
    )
  }
  if (!accesos || !suyos) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}>
        <CircularProgress aria-label="Cargando sus audios" />
      </Box>
    )
  }
  if (!oyente) {
    return (
      <Box>
        <Volver />
        <Alert severity="info">Esta persona no está entre tus oyentes.</Alert>
      </Box>
    )
  }

  const nombre = etiquetaOyente(oyente)
  const activo = oyente.estado === 'activo'
  const inactiva = oyente.estado === 'inactivo'
  // Lo que se puede añadir: los de la Biblioteca que no son «Hecho para»
  // otra persona y que aún no tiene.
  const yaLoTiene = new Set(suyos.map((s) => s.audio.id))
  const disponibles = accesos.biblioteca.filter(
    (a) => !a.hechoPara || a.hechoPara === oyenteUid,
  )

  const enviar = async (ids: string[]) => {
    try {
      await enviarConNota(uid, accesos, oyenteUid, ids, nota)
      setAviso(
        ids.length === 1
          ? `Enviado a ${nombre}. Ya lo tiene en «Para ti».`
          : `Enviados ${ids.length} audios a ${nombre}. Ya los tiene en «Para ti».`,
      )
      setNota('')
      return null
    } catch (e) {
      console.error('No se pudo enviar', e)
      return 'No se pudo enviar. Comprueba que su vínculo sigue activo e inténtalo de nuevo.'
    }
  }

  const quitar = async () => {
    if (!quitando) return
    setOcupado(true)
    try {
      if (quitando.envio) {
        await retirarAudio(uid, accesos, quitando.envio)
        setAviso(`Le has quitado «${quitando.audio.titulo}». Ya no lo ve. Sigue en tu Biblioteca.`)
      } else {
        await borrarAudio(quitando.audio)
        setAviso(`«${quitando.audio.titulo}» borrado.`)
      }
    } catch (e) {
      console.error('No se pudo quitar', e)
      setAviso('No se pudo quitar. Inténtalo de nuevo.')
    } finally {
      setOcupado(false)
      setQuitando(null)
    }
  }

  return (
    <Box component="section" aria-labelledby="persona-titulo">
      <Volver />
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1, flexWrap: 'wrap' }}>
        <Avatar sx={{ bgcolor: 'primary.light', color: 'primary.main' }}>
          {nombre.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() ?? '?'}
        </Avatar>
        <Typography id="persona-titulo" variant="h5" component="h1" sx={{ fontWeight: 400, minWidth: 0 }} noWrap>
          {nombre}
        </Typography>
        <Chip
          size="small"
          variant="outlined"
          label={activo ? 'Activo' : inactiva ? 'Ya no está en tu lista' : 'En pausa'}
          color={activo ? 'success' : inactiva ? 'default' : 'warning'}
        />
        <Box sx={{ flex: 1 }} />
        {!inactiva && (
          <>
            <Button
              variant="outlined"
              startIcon={<AddRounded />}
              onClick={() => setEligiendo(true)}
              disabled={!activo}
            >
              Añadir desde Biblioteca
            </Button>
            <Button
              variant="contained"
              startIcon={<FileUploadOutlined />}
              onClick={() => setSubiendo(true)}
              disabled={!activo}
            >
              Subir audio
            </Button>
          </>
        )}
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Solo esta persona escucha estos audios. Nunca van a listas ni programas.
      </Typography>

      {inactiva && vuelveAEstar(oyente, correos) ? (
        <Alert severity="info" sx={{ mb: 2 }}>
          Su Gmail vuelve a estar en tu lista: aún no ha entrado. Cuando entre,
          recupera todo lo suyo.
        </Alert>
      ) : inactiva ? (
        <Alert severity="info" sx={{ mb: 2 }} action={<AccionesInactiva uid={uid} oyente={oyente} onAviso={setAviso} />}>
          Ya no está en tu lista de Gmails: no tiene acceso a nada. Sus audios se guardan aquí.
        </Alert>
      ) : !activo ? (
        <Alert severity="info" sx={{ mb: 2 }}>
          Está en pausa: ahora no ve estos audios. Reanuda su vínculo en Oyentes para enviarle más.
        </Alert>
      ) : null}

      {suyos.length === 0 ? (
        <Paper variant="outlined" sx={[{ py: 6, px: 2, textAlign: 'center' }, animacionEntrada({ retardo: 40 })]}>
          <Typography color="text.secondary">Todavía no le has enviado ningún audio.</Typography>
        </Paper>
      ) : (
        <Paper
          variant="outlined"
          component="ul"
          aria-labelledby="persona-titulo"
          sx={[{ listStyle: 'none', m: 0, p: 0, overflow: 'hidden', opacity: inactiva ? 0.7 : 1 }, animacionEntrada({ retardo: 40 })]}
        >
          {suyos.map((s, i) => (
            <Box
              component="li"
              key={s.clave}
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '44px minmax(0, 1fr)', sm: '48px minmax(0, 1fr) auto' },
                columnGap: { xs: 1.25, sm: 2 },
                rowGap: 1,
                alignItems: 'start',
                px: { xs: 1.5, sm: 2 },
                py: 1.5,
                borderTop: i === 0 ? 'none' : '1px solid',
                borderColor: 'divider',
              }}
            >
              <PortadaAudio
                profesionalUid={uid}
                fotoPrincipalId={fotoPrincipalId}
                portada={s.audio.portada}
                audioId={s.audio.id}
                portadaImagen={s.audio.portadaImagen}
                biblioteca={s.audio.tipo === 'biblioteca'}
                style={{ width: '100%', aspectRatio: '1', borderRadius: 10, display: 'block' }}
              />
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 500 }} noWrap>
                  {s.audio.titulo}
                </Typography>
                <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', flexWrap: 'wrap', mt: 0.25 }}>
                  <Typography variant="body2" color="text.secondary">
                    {s.fecha
                      ? `${s.envio ? 'Enviado' : 'Creado'} el ${formatoFecha.format(s.fecha)}`
                      : s.envio
                        ? 'Enviado'
                        : 'Creado'}
                  </Typography>
                  {s.audio.hechoPara === oyenteUid && <Chip size="small" label="Hecho para esta persona" />}
                  {!s.envio && (
                    <Chip
                      size="small"
                      variant="outlined"
                      label={s.audio.estado === 'publicado' ? 'Audio de antes' : 'Audio de antes · Borrador'}
                    />
                  )}
                </Box>
                {s.envio && (
                  <Typography
                    variant="body2"
                    sx={{
                      mt: 0.75,
                      color: s.nota ? 'text.primary' : 'text.secondary',
                      fontStyle: s.nota ? 'normal' : 'italic',
                      whiteSpace: 'pre-line',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {s.nota ? `«${s.nota}»` : 'Sin nota'}
                  </Typography>
                )}
              </Box>
              <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end', gridColumn: { xs: '1 / -1', sm: 'auto' } }}>
                {s.envio ? (
                  <Button size="small" onClick={() => setEditandoNota(s)} disabled={inactiva}>
                    {s.nota ? 'Editar nota' : 'Añadir nota'}
                  </Button>
                ) : (
                  <Button size="small" onClick={() => setEditandoAntiguo(s.audio)} disabled={inactiva}>
                    Editar
                  </Button>
                )}
                <Button
                  size="small"
                  color="error"
                  onClick={() => setQuitando(s)}
                  disabled={inactiva}
                  aria-label={`Quitar «${s.audio.titulo}»`}
                >
                  {s.envio ? 'Quitar' : 'Borrar'}
                </Button>
              </Box>
            </Box>
          ))}
        </Paper>
      )}

      {eligiendo && (
        <DialogoElegirAudios
          titulo={`Enviar a ${nombre}`}
          explicacion="Elige audios de tu Biblioteca. Solo los oirá esta persona."
          audios={disponibles}
          yaLoTiene={yaLoTiene}
          varios
          accion="Enviar"
          onConfirmar={enviar}
          onCerrar={() => {
            setEligiendo(false)
            setNota('')
          }}
          extra={
            <TextField
              fullWidth
              label={`Nota para ${nombre} (opcional)`}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              multiline
              minRows={2}
              maxRows={5}
              sx={{ mt: 2 }}
              helperText={`${nota.length}/${MAX_NOTA_ENVIO} · Va con cada audio que envíes ahora. Puedes cambiarla después.`}
              slotProps={{ htmlInput: { maxLength: MAX_NOTA_ENVIO } }}
            />
          }
        />
      )}

      {subiendo && (
        <DialogoAudio
          uid={uid}
          ordenNuevo={0}
          fotoPrincipalId={fotoPrincipalId}
          paraPersona={{
            oyenteUid,
            nombre,
            onEnviar: (audioId, texto) => enviarConNota(uid, accesos, oyenteUid, [audioId], texto),
          }}
          onCerrar={(mensaje) => {
            setSubiendo(false)
            if (mensaje) setAviso(mensaje)
          }}
        />
      )}

      {editandoAntiguo && (
        <DialogoAudio
          uid={uid}
          audio={editandoAntiguo}
          ordenNuevo={0}
          fotoPrincipalId={fotoPrincipalId}
          personal={{ oyentes: accesos.vinculos as OyenteDelProfesional[] }}
          onCerrar={(mensaje) => {
            setEditandoAntiguo(null)
            if (mensaje) setAviso(mensaje)
          }}
        />
      )}

      {editandoNota?.envio && (
        <DialogoNota
          titulo={editandoNota.audio.titulo}
          nombre={nombre}
          inicial={editandoNota.nota}
          onGuardar={async (texto) => {
            await cambiarNota(editandoNota.audio.id, oyenteUid, texto)
            setAviso(texto.trim() ? 'Nota guardada. Ya la ve.' : 'Nota quitada.')
          }}
          onCerrar={() => setEditandoNota(null)}
        />
      )}

      <Dialog open={quitando !== null} onClose={() => !ocupado && setQuitando(null)} aria-labelledby="quitar-audio-titulo">
        <DialogTitle id="quitar-audio-titulo" sx={{ overflowWrap: 'anywhere' }}>
          {quitando?.envio ? `¿Quitarle «${quitando?.audio.titulo}»?` : `¿Borrar «${quitando?.audio.titulo}»?`}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            {quitando?.envio
              ? `${nombre} dejará de verlo al momento. El audio sigue en tu Biblioteca.`
              : 'Es un audio de antes, solo para esta persona: se borra del todo y no se puede deshacer.'}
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
            {quitando?.envio ? 'Quitar' : 'Borrar'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={aviso !== null} autoHideDuration={4000} onClose={() => setAviso(null)} message={aviso} />
    </Box>
  )
}

function Volver() {
  return (
    <Button component={EnlaceRouter} to="/profesional/audios/personas" startIcon={<ArrowBackRounded />} sx={{ mb: 2 }}>
      Para una persona
    </Button>
  )
}

/** Escribir o cambiar la nota de un audio enviado. */
function DialogoNota({
  titulo,
  nombre,
  inicial,
  onGuardar,
  onCerrar,
}: {
  titulo: string
  nombre: string
  inicial: string
  onGuardar: (nota: string) => Promise<void>
  onCerrar: () => void
}) {
  const [nota, setNota] = useState(inicial)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const guardar = async () => {
    setGuardando(true)
    try {
      await onGuardar(nota)
      onCerrar()
    } catch {
      setError('No se pudo guardar la nota. Inténtalo de nuevo.')
      setGuardando(false)
    }
  }
  return (
    <Dialog open onClose={() => !guardando && onCerrar()} maxWidth="sm" fullWidth aria-labelledby="nota-titulo">
      <DialogTitle id="nota-titulo" sx={{ overflowWrap: 'anywhere' }}>
        Nota para {nombre}
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Va con «{titulo}». La verá junto al audio.
        </Typography>
        <TextField
          fullWidth
          autoFocus
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          multiline
          minRows={3}
          maxRows={8}
          helperText={`${nota.length}/${MAX_NOTA_ENVIO}`}
          slotProps={{ htmlInput: { maxLength: MAX_NOTA_ENVIO, 'aria-label': `Nota para ${nombre}` } }}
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
          disabled={guardando || nota === inicial}
        >
          Guardar nota
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default PaginaPersona
