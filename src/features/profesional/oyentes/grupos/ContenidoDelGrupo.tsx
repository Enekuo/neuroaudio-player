import { useState } from 'react'
import { Link as EnlaceRouter } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Paper from '@mui/material/Paper'
import Typography from '@mui/material/Typography'
import AddRounded from '@mui/icons-material/AddRounded'
import type { Grupo } from '../../../grupos/modelo'
import { nombreLista } from '../../../listasProfesional/modelo'
import type { DatosDeAccesos } from '../../../programasProfesional/accesos'
import { guardarConAccesos } from '../../../programasProfesional/escribirConAccesos'
import type { AccesoPrograma } from '../../../programasProfesional/modelo'
import {
  cambioParaLista,
  cambioParaPrograma,
  paraQuienDeLista,
  paraQuienDePrograma,
} from '../../../programasProfesional/paraQuien'
import { AHORA, type Operacion } from '../../../programasProfesional/planEscritura'
import { operacionCambiarPrograma } from '../../../programasProfesional/programaService'
import { useAccesos } from '../../listas/ContextoAccesos'
import { useDatosOyentes } from '../DatosOyentes'

/** Una lista o un programa, para elegirlo desde el grupo. */
type Elemento = {
  tipo: 'lista' | 'programa'
  id: string
  titulo: string
  publicado: boolean
  /** Ya es para todos: no hace falta darlo a un grupo. */
  todos: boolean
  enGrupo: boolean
}

function elementos(accesos: DatosDeAccesos, grupoId: string): Elemento[] {
  return [
    ...(accesos.listas ?? []).map((l) => ({
      tipo: 'lista' as const,
      id: l.id,
      titulo: nombreLista(l),
      publicado: l.estado === 'publicado',
      todos: l.para === 'todos',
      enGrupo: l.para !== 'todos' && l.grupos.includes(grupoId),
    })),
    ...accesos.programas.map((p) => ({
      tipo: 'programa' as const,
      id: p.id,
      titulo: p.titulo,
      publicado: p.estado === 'publicado',
      todos: p.para === 'todos',
      enGrupo: p.para !== 'todos' && p.grupos.includes(grupoId),
    })),
  ]
}

/**
 * Da o quita un grupo en varias listas y programas a la vez, con sus
 * accesos, en la misma escritura. Es el mismo dato que «¿Para quién es?»
 * en el editor de cada lista o programa.
 */
async function cambiarGrupoEn(
  uid: string,
  accesos: DatosDeAccesos,
  grupoId: string,
  cambios: { tipo: 'lista' | 'programa'; id: string; poner: boolean }[],
) {
  const principal: Operacion[] = []
  const quitan: Operacion[] = []
  const dan: Operacion[] = []
  let listas = accesos.listas ?? []
  let programas = accesos.programas
  let accesosLista = accesos.accesosLista ?? []
  let accesosPrograma: AccesoPrograma[] = accesos.accesos
  const conGrupo = (grupos: string[], poner: boolean) =>
    poner ? [...new Set([...grupos, grupoId])] : grupos.filter((g) => g !== grupoId)

  for (const c of cambios) {
    if (c.tipo === 'lista') {
      const lista = listas.find((l) => l.id === c.id)
      if (!lista || lista.para === 'todos') continue
      const antes = paraQuienDeLista(lista, accesosLista)
      const nuevo = { ...antes, grupos: conGrupo(antes.grupos, c.poner) }
      const para = cambioParaLista(uid, lista.id, antes, nuevo, accesosLista)
      principal.push({
        tipo: 'update',
        ruta: `listasProfesional/${lista.id}`,
        datos: { ...para.campos, actualizadoEn: AHORA },
      })
      listas = listas.map((l) => (l.id === lista.id ? { ...l, ...para.campos } : l))
      accesosLista = para.accesos
    } else {
      const programa = programas.find((p) => p.id === c.id)
      if (!programa || programa.para === 'todos') continue
      const antes = paraQuienDePrograma(programa, accesosPrograma)
      const nuevo = { ...antes, grupos: conGrupo(antes.grupos, c.poner) }
      const para = cambioParaPrograma(uid, programa, antes, nuevo, accesosPrograma)
      principal.push(operacionCambiarPrograma(programa, { para: para.campos }))
      quitan.push(...para.quitan)
      dan.push(...para.dan)
      programas = programas.map((p) =>
        p.id === programa.id
          ? { ...p, para: para.campos.para, grupos: para.campos.grupos }
          : p,
      )
      accesosPrograma = para.accesos as AccesoPrograma[]
    }
  }
  if (principal.length === 0) return
  await guardarConAccesos(uid, accesos, {
    principal,
    quitan,
    dan,
    despues: { listas, programas, accesosLista, accesos: accesosPrograma },
  })
}

/** «Listas y programas» en la página de un grupo. */
function ContenidoDelGrupo({ grupo }: { grupo: Grupo }) {
  const { uid, avisar } = useDatosOyentes()
  const { accesos, error } = useAccesos()
  const [eligiendo, setEligiendo] = useState(false)
  const [quitando, setQuitando] = useState<string | null>(null)

  const suyos = accesos ? elementos(accesos, grupo.id).filter((e) => e.enGrupo) : null

  const quitar = async (e: Elemento) => {
    if (!accesos) return
    setQuitando(e.id)
    try {
      await cambiarGrupoEn(uid, accesos, grupo.id, [{ tipo: e.tipo, id: e.id, poner: false }])
      avisar(`«${e.titulo}» ya no es para «${grupo.nombre}»`)
    } catch (err) {
      console.error('No se pudo quitar del grupo', err)
      avisar('No se pudo quitar. Inténtalo de nuevo.')
    } finally {
      setQuitando(null)
    }
  }

  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5, flexWrap: 'wrap' }}>
        <Typography variant="h6" component="h2" sx={{ fontWeight: 400 }}>
          Listas y programas
        </Typography>
        {suyos && <Typography color="text.secondary">({suyos.length})</Typography>}
        <Box sx={{ flex: 1 }} />
        <Button
          variant="outlined"
          startIcon={<AddRounded />}
          onClick={() => setEligiendo(true)}
          disabled={!accesos}
        >
          Añadir listas y programas
        </Button>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        Las personas de este grupo ven las que estén publicadas, mientras su
        vínculo esté activo. Es lo mismo que elegir este grupo en «¿Para quién
        es?» al editar la lista o el programa.
      </Typography>
      {error ? (
        <Alert severity="error">
          No se pudieron cargar tus listas y programas. Revisa tu conexión.
        </Alert>
      ) : !suyos ? (
        <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}>
          <CircularProgress size={24} aria-label="Cargando sus listas y programas" />
        </Box>
      ) : suyos.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 5, px: 2, textAlign: 'center' }}>
          <Typography color="text.secondary">
            Este grupo aún no tiene listas ni programas.
          </Typography>
        </Paper>
      ) : (
        <Paper
          variant="outlined"
          component="ul"
          sx={{ listStyle: 'none', m: 0, p: 0, overflow: 'hidden' }}
        >
          {suyos.map((c, i) => (
            <Box
              component="li"
              key={c.id}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                px: { xs: 1.5, sm: 2 },
                py: 1.25,
                borderTop: i === 0 ? 'none' : '1px solid',
                borderColor: 'divider',
              }}
            >
              <Typography
                component={EnlaceRouter}
                to={
                  c.tipo === 'lista'
                    ? `/profesional/listas/${c.id}`
                    : `/profesional/listas/programas/${c.id}`
                }
                sx={{
                  flex: 1,
                  minWidth: 0,
                  color: 'text.primary',
                  textDecoration: 'none',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  '&:hover': { textDecoration: 'underline' },
                }}
              >
                {c.titulo}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                {c.tipo === 'lista' ? 'Lista' : 'Programa'}
                {c.publicado ? '' : ' · Borrador'}
              </Typography>
              <Button
                size="small"
                color="error"
                onClick={() => void quitar(c)}
                disabled={quitando !== null}
                aria-label={`Quitar «${c.titulo}» de este grupo`}
              >
                {quitando === c.id ? <CircularProgress size={16} color="inherit" /> : 'Quitar'}
              </Button>
            </Box>
          ))}
        </Paper>
      )}

      {eligiendo && accesos && (
        <DialogoElegir
          grupo={grupo}
          elementos={elementos(accesos, grupo.id)}
          onGuardar={async (cambios) => {
            await cambiarGrupoEn(uid, accesos, grupo.id, cambios)
            avisar('Guardado. Las personas del grupo ven lo que esté publicado.')
          }}
          onCerrar={() => setEligiendo(false)}
        />
      )}
    </>
  )
}

function DialogoElegir({
  grupo,
  elementos: lista,
  onGuardar,
  onCerrar,
}: {
  grupo: Grupo
  elementos: Elemento[]
  onGuardar: (cambios: { tipo: 'lista' | 'programa'; id: string; poner: boolean }[]) => Promise<void>
  onCerrar: () => void
}) {
  const [marcados, setMarcados] = useState(
    () => new Set(lista.filter((e) => e.enGrupo).map((e) => e.id)),
  )
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cambios = lista
    .filter((e) => !e.todos && marcados.has(e.id) !== e.enGrupo)
    .map((e) => ({ tipo: e.tipo, id: e.id, poner: marcados.has(e.id) }))

  const guardar = async () => {
    setGuardando(true)
    setError(null)
    try {
      await onGuardar(cambios)
      onCerrar()
    } catch (e) {
      console.error('No se pudieron guardar las listas del grupo', e)
      setError('No se pudo guardar. Inténtalo de nuevo.')
      setGuardando(false)
    }
  }

  const seccion = (tipo: 'lista' | 'programa', titulo: string) => {
    const deTipo = lista.filter((e) => e.tipo === tipo)
    return (
      <Box sx={{ mb: 2 }}>
        <Typography sx={{ fontWeight: 500, mb: 0.5 }}>{titulo}</Typography>
        {deTipo.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {tipo === 'lista' ? 'Aún no tienes listas.' : 'Aún no tienes programas.'}
          </Typography>
        ) : (
          deTipo.map((e) => (
            <Box
              key={e.id}
              component="label"
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                py: 0.25,
                cursor: e.todos ? 'default' : 'pointer',
                opacity: e.todos ? 0.6 : 1,
              }}
            >
              <Checkbox
                checked={e.todos || marcados.has(e.id)}
                disabled={e.todos || guardando}
                onChange={() =>
                  setMarcados((m) => {
                    const n = new Set(m)
                    if (n.has(e.id)) n.delete(e.id)
                    else n.add(e.id)
                    return n
                  })
                }
              />
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography noWrap>{e.titulo}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {e.todos ? 'Ya es para todos tus oyentes' : e.publicado ? 'Publicada' : 'Borrador'}
                </Typography>
              </Box>
            </Box>
          ))
        )}
      </Box>
    )
  }

  return (
    <Dialog
      open
      onClose={() => !guardando && onCerrar()}
      maxWidth="sm"
      fullWidth
      aria-labelledby="elegir-contenido-titulo"
    >
      <DialogTitle id="elegir-contenido-titulo" sx={{ overflowWrap: 'anywhere' }}>
        Listas y programas de «{grupo.nombre}»
      </DialogTitle>
      <DialogContent dividers>
        {seccion('lista', 'Listas')}
        {seccion('programa', 'Programas')}
        {error && <Alert severity="error">{error}</Alert>}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onCerrar} disabled={guardando}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          disableElevation
          sx={{ borderRadius: 999, px: 3 }}
          onClick={() => void guardar()}
          disabled={guardando || cambios.length === 0}
          startIcon={guardando ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default ContenidoDelGrupo
