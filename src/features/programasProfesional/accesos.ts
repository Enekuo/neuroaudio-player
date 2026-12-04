import type { AudioProfesional, EnvioAudio } from '../audiosProfesional/modelo'
import type { ListaProfesional } from '../listasProfesional/modelo'
import type { AccesoPrograma, ProgramaProfesional } from './modelo'

// Quién puede oír cada audio de la Biblioteca. Las reglas de Storage solo
// pueden mirar dos documentos por descarga (el vínculo y el audio), así que
// esto se guarda ya calculado:
// - en el vínculo de cada persona: `audiosBiblioteca` (sus envíos y los
//   audios de las listas y programas publicados que tiene ella sola) y
//   `listas` (esas listas, para ver su imagen);
// - en cada audio de la Biblioteca: `publicoEnAudios` (su general en Audios
//   está publicado), `enProgramaPublico` (está en una lista o un programa
//   para todos publicado) y `grupos` (los grupos de las listas y programas
//   publicados que lo contienen).
// Lo calcula el panel con lo que ya tiene y escribe solo lo que no cuadra.
// Un audio «Hecho para» una persona nunca va a listas, programas ni grupos.

type Vinculo = {
  oyenteUid: string
  audiosBiblioteca: string[]
  listas?: string[]
}

/** Una persona suelta de una lista «para algunos» (accesosLista). */
export type AccesoLista = { listaId: string; oyenteUid: string }

export type CambioVinculo = {
  oyenteUid: string
  audiosBiblioteca: string[]
  listas: string[]
}

export type CambioAudio = {
  audioId: string
  publicoEnAudios: boolean
  enProgramaPublico: boolean
  grupos: string[]
}

export type CambiosDeAccesos = {
  vinculos: CambioVinculo[]
  audios: CambioAudio[]
}

export type DatosDeAccesos = {
  biblioteca: AudioProfesional[]
  generales: AudioProfesional[]
  envios: EnvioAudio[]
  programas: ProgramaProfesional[]
  accesos: AccesoPrograma[]
  listas?: ListaProfesional[]
  accesosLista?: AccesoLista[]
  vinculos: Vinculo[]
}

const mismos = (a: readonly string[], b: readonly string[]) => {
  if (a.length !== b.length) return false
  const sb = new Set(b)
  return a.every((x) => sb.has(x))
}

/** Lo que debería tener cada vínculo y cada audio (todo, cuadre o no). */
export function accesosDebidos(datos: DatosDeAccesos) {
  const enBiblioteca = new Set(
    datos.biblioteca.filter((a) => !a.hechoPara).map((a) => a.id),
  )
  const todosEnBiblioteca = new Set(datos.biblioteca.map((a) => a.id))
  const programas = datos.programas.filter((p) => p.estado === 'publicado')
  const listas = (datos.listas ?? []).filter((l) => l.estado === 'publicado')
  const programaPorId = new Map(programas.map((p) => [p.id, p]))
  const listaPorId = new Map(listas.map((l) => [l.id, l]))

  // Lo de cada persona.
  const audiosDe = new Map<string, Set<string>>()
  const listasDe = new Map<string, Set<string>>()
  const dar = (mapa: Map<string, Set<string>>, oyenteUid: string, id: string) => {
    if (!mapa.has(oyenteUid)) mapa.set(oyenteUid, new Set())
    mapa.get(oyenteUid)!.add(id)
  }
  for (const e of datos.envios)
    if (todosEnBiblioteca.has(e.audioId)) dar(audiosDe, e.oyenteUid, e.audioId)
  for (const a of datos.accesos) {
    const programa = programaPorId.get(a.programaId)
    if (programa && programa.para !== 'todos')
      programa.pasos
        .filter((id) => enBiblioteca.has(id))
        .forEach((id) => dar(audiosDe, a.oyenteUid, id))
  }
  for (const a of datos.accesosLista ?? []) {
    const lista = listaPorId.get(a.listaId)
    if (lista && lista.para === 'algunos') {
      dar(listasDe, a.oyenteUid, lista.id)
      lista.audios
        .filter((id) => enBiblioteca.has(id))
        .forEach((id) => dar(audiosDe, a.oyenteUid, id))
    }
  }

  // Lo de cada audio.
  const paraTodos = new Set<string>()
  const gruposDe = new Map<string, Set<string>>()
  const contenido = [
    ...programas.map((p) => ({
      ids: p.pasos,
      todos: p.para === 'todos',
      grupos: p.para === 'todos' ? [] : (p.grupos ?? []),
    })),
    ...listas.map((l) => ({
      ids: l.audios,
      todos: l.para === 'todos',
      grupos: l.para === 'algunos' ? (l.grupos ?? []) : [],
    })),
  ]
  for (const c of contenido) {
    for (const id of c.ids) {
      if (!enBiblioteca.has(id)) continue
      if (c.todos) paraTodos.add(id)
      for (const g of c.grupos) dar(gruposDe, id, g)
    }
  }
  const enAudiosPublicado = new Set(
    datos.generales.flatMap((g) =>
      g.deMisAudios && g.estado === 'publicado' ? [g.deMisAudios] : [],
    ),
  )
  return { audiosDe, listasDe, paraTodos, gruposDe, enAudiosPublicado }
}

export function calcularAccesos(datos: DatosDeAccesos): CambiosDeAccesos {
  const { audiosDe, listasDe, paraTodos, gruposDe, enAudiosPublicado } =
    accesosDebidos(datos)

  const vinculos = datos.vinculos.flatMap((v) => {
    const audiosBiblioteca = [...(audiosDe.get(v.oyenteUid) ?? [])].sort()
    const listas = [...(listasDe.get(v.oyenteUid) ?? [])].sort()
    return mismos(audiosBiblioteca, v.audiosBiblioteca) &&
      mismos(listas, v.listas ?? [])
      ? []
      : [{ oyenteUid: v.oyenteUid, audiosBiblioteca, listas }]
  })

  const audios = datos.biblioteca.flatMap((b) => {
    const publicoEnAudios = enAudiosPublicado.has(b.id)
    const enProgramaPublico = paraTodos.has(b.id)
    const grupos = [...(gruposDe.get(b.id) ?? [])].sort()
    return publicoEnAudios === b.publicoEnAudios &&
      enProgramaPublico === b.enProgramaPublico &&
      mismos(grupos, b.grupos ?? [])
      ? []
      : [{ audioId: b.id, publicoEnAudios, enProgramaPublico, grupos }]
  })

  return { vinculos, audios }
}
