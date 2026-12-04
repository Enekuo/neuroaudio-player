import Box from '@mui/material/Box'
import Checkbox from '@mui/material/Checkbox'
import Chip from '@mui/material/Chip'
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Typography from '@mui/material/Typography'
import { alpha } from '@mui/material/styles'
import { textoPersonas, type Grupo } from '../../grupos/modelo'
import type { OyenteDelProfesional } from '../../perfilProfesional/modelo'
import {
  cuantasLoVeran,
  textoParaQuien,
  tipoPara,
  type ParaQuien,
} from '../../programasProfesional/paraQuien'
import { PuntoGrupo } from '../oyentes/grupos/ChipGrupo'
import SelectorPersonas from '../programas/SelectorPersonas'

/**
 * Etiqueta «Para quién» de una tarjeta: «Para todos» (verde, como hasta
 * ahora), sus grupos y personas (azul claro) o «Sin asignar» (gris).
 */
export function EtiquetaParaQuien({
  paraQuien,
  grupos,
}: {
  paraQuien: ParaQuien
  grupos: readonly Grupo[]
}) {
  const tipo = tipoPara(paraQuien, new Set(grupos.map((g) => g.id)))
  const texto = textoParaQuien(paraQuien, grupos)
  return (
    <Chip
      size="small"
      label={texto}
      title={texto}
      variant={tipo === 'sinAsignar' ? 'outlined' : 'filled'}
      sx={[
        { maxWidth: '100%' },
        tipo === 'todos'
          ? { bgcolor: 'pro.verdeFondo', color: 'pro.verdeTexto' }
          : tipo === 'algunos'
            ? { bgcolor: 'primary.light', color: 'primary.dark' }
            : { color: 'text.secondary' },
      ]}
    />
  )
}

/**
 * «¿Para quién es?» (editor de una lista y de un programa): «Todos mis
 * oyentes» o «Solo algunos», con sus grupos y personas sueltas, y cuántas
 * personas lo verán.
 */
export function SelectorParaQuien({
  valor,
  onCambiar,
  grupos,
  oyentes,
  maximoPersonas,
  deshabilitado = false,
  textoTodos,
}: {
  valor: ParaQuien
  onCambiar: (valor: ParaQuien) => void
  grupos: readonly Grupo[]
  /** Sus vínculos (las personas se eligen entre las activas). */
  oyentes: OyenteDelProfesional[]
  maximoPersonas: number
  deshabilitado?: boolean
  /** Lo que significa «Todos mis oyentes» en una lista o en un programa. */
  textoTodos: string
}) {
  const personasPorGrupo = new Map<string, number>()
  for (const o of oyentes)
    if (o.estado !== 'inactivo')
      for (const g of o.grupos)
        personasPorGrupo.set(g, (personasPorGrupo.get(g) ?? 0) + 1)
  const veran = cuantasLoVeran(valor, oyentes)
  const sinNadie = !valor.todos && tipoPara(valor, new Set(grupos.map((g) => g.id))) === 'sinAsignar'

  return (
    <Box component="fieldset" sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}>
      <Typography component="legend" sx={{ fontWeight: 600, mb: 1, p: 0 }}>
        ¿Para quién es?
      </Typography>
      <Box
        sx={(t) => ({
          border: '2px solid',
          borderColor: 'primary.main',
          borderRadius: 2,
          bgcolor: alpha(t.palette.primary.main, 0.03),
          px: 2,
          py: 1.5,
        })}
      >
        <RadioGroup
          value={valor.todos ? 'todos' : 'algunos'}
          onChange={(e) =>
            onCambiar({ ...valor, todos: e.target.value === 'todos' })
          }
        >
          <FormControlLabel
            value="todos"
            control={<Radio />}
            label="Todos mis oyentes"
            disabled={deshabilitado}
          />
          <FormControlLabel
            value="algunos"
            control={<Radio />}
            label="Solo algunos"
            disabled={deshabilitado}
          />
        </RadioGroup>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {valor.todos
            ? textoTodos
            : 'Las personas de los grupos que elijas y las que añadas una a una. Puedes cambiarlo cuando quieras.'}
        </Typography>

        {!valor.todos && (
          <>
            <Typography sx={{ fontWeight: 500, mt: 2, mb: 0.5 }}>Grupos</Typography>
            {grupos.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                Aún no tienes grupos. Créalos en Oyentes › Grupos.
              </Typography>
            ) : (
              <Box sx={{ display: 'grid' }}>
                {grupos.map((g) => {
                  const marcado = valor.grupos.includes(g.id)
                  return (
                    <FormControlLabel
                      key={g.id}
                      disabled={deshabilitado}
                      control={
                        <Checkbox
                          checked={marcado}
                          onChange={() =>
                            onCambiar({
                              ...valor,
                              grupos: marcado
                                ? valor.grupos.filter((x) => x !== g.id)
                                : [...valor.grupos, g.id],
                            })
                          }
                        />
                      }
                      label={
                        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
                          <PuntoGrupo color={g.color} />
                          <span>{g.nombre}</span>
                          <Box component="span" sx={{ color: 'text.secondary', fontSize: 13 }}>
                            · {textoPersonas(personasPorGrupo.get(g.id) ?? 0)}
                          </Box>
                        </Box>
                      }
                      sx={{ mr: 0 }}
                    />
                  )
                })}
              </Box>
            )}
            <Typography sx={{ fontWeight: 500, mt: 2, mb: 1 }}>Personas</Typography>
            <SelectorPersonas
              oyentes={oyentes}
              elegidos={valor.personas}
              onCambiar={(personas) => onCambiar({ ...valor, personas })}
              maximo={maximoPersonas}
              deshabilitado={deshabilitado}
            />
          </>
        )}

        <Typography variant="body2" sx={{ mt: 1.5, fontWeight: 500 }}>
          {sinNadie
            ? 'Sin asignar: solo lo ves tú.'
            : veran === 1
              ? 'Lo verá 1 persona ahora.'
              : `Lo verán ${veran} personas ahora.`}
        </Typography>
      </Box>
    </Box>
  )
}
