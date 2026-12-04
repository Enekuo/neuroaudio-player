import { describe, expect, it } from 'vitest'
import type { OyenteDelProfesional } from '../perfilProfesional/modelo'
import type { AudioProfesional, EnvioAudio } from './modelo'
import { audiosDePersona, filtrarTarjetas, loQueSeBorra, tarjetasPersonas } from './paraUnaPersona'

const dia = (d: number) => new Date(2026, 0, d)
const audio = (id: string, extra: Partial<AudioProfesional> = {}) =>
  ({ id, titulo: id, tipo: 'biblioteca', creadoEn: dia(1), ...extra }) as AudioProfesional
const envio = (audioId: string, oyenteUid: string, d: number, nota = ''): EnvioAudio => ({
  id: `${audioId}__${oyenteUid}`,
  profesionalUid: 'pro',
  audioId,
  oyenteUid,
  creadoEn: dia(d),
  nota,
})
const oyente = (oyenteUid: string, nombre: string, estado: OyenteDelProfesional['estado'] = 'activo') =>
  ({ oyenteUid, nombre, estado, email: `${oyenteUid}@gmail.com`, grupos: [] }) as unknown as OyenteDelProfesional

const datos = {
  biblioteca: [audio('b1'), audio('b2', { hechoPara: 'ana' }), audio('b3')],
  envios: [envio('b1', 'ana', 3, 'Para dormir'), envio('b2', 'ana', 5), envio('b1', 'luis', 2), envio('borrado', 'ana', 9)],
  personales: [audio('p1', { tipo: 'personal', destinatarioUid: 'ana', creadoEn: dia(4) })],
}

describe('«Para una persona», por persona', () => {
  it('sus audios: lo enviado (con nota) y lo de antes, del último al primero (sin los borrados)', () => {
    const suyos = audiosDePersona('ana', datos)
    expect(suyos.map((s) => [s.audio.id, s.nota, s.envio ? 'envío' : 'de antes'])).toEqual([
      ['b2', '', 'envío'],
      ['p1', '', 'de antes'],
      ['b1', 'Para dormir', 'envío'],
    ])
  })

  it('una tarjeta por persona (cuántos y el último), por nombre; las inactivas, aparte', () => {
    const { vigentes, inactivas } = tarjetasPersonas(
      [oyente('luis', 'Luis'), oyente('ana', 'Ana'), oyente('vera', 'Vera', 'pausado'), oyente('rosa', 'Rosa', 'inactivo')],
      datos,
    )
    expect(vigentes.map((t) => [t.nombre, t.audios, t.ultimo])).toEqual([
      ['Ana', 3, dia(5)],
      ['Luis', 1, dia(2)],
      ['Vera', 0, null],
    ])
    expect(inactivas.map((t) => t.nombre)).toEqual(['Rosa'])
    // Si su Gmail vuelve a estar en la lista, ya no sale entre las inactivas.
    expect(
      tarjetasPersonas([oyente('rosa', 'Rosa', 'inactivo')], datos, new Set(['rosa@gmail.com'])).inactivas,
    ).toEqual([])
    expect(filtrarTarjetas(vigentes, 'lui').map((t) => t.nombre)).toEqual(['Luis'])
  })

  it('«Eliminar sus audios»: lo suyo y solo lo suyo', () => {
    const b = loQueSeBorra('ana', {
      ...datos,
      accesosPrograma: [{ id: 'p__ana', oyenteUid: 'ana' }, { id: 'p__luis', oyenteUid: 'luis' }],
      accesosLista: [{ listaId: 'l', oyenteUid: 'ana' }],
    })
    expect(b.envios.map((e) => e.id)).toEqual(['b1__ana', 'b2__ana', 'borrado__ana'])
    // Solo los hechos para ella; b1 (también de Luis) se queda.
    expect(b.hechosParaElla.map((a) => a.id)).toEqual(['b2'])
    expect(b.personales.map((a) => a.id)).toEqual(['p1'])
    expect(b.accesosPrograma.map((a) => a.id)).toEqual(['p__ana'])
    expect(b.accesosLista).toHaveLength(1)
  })
})
