import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { escucharMisGrupos } from '../../grupos/grupoService'
import type { Grupo } from '../../grupos/modelo'
import type { DatosDeAccesos } from '../../programasProfesional/accesos'
import { useMantenerAccesos } from '../../programasProfesional/useMantenerAccesos'

type Valor = {
  /** Todo lo que decide quién oye cada audio (null mientras carga). */
  accesos: DatosDeAccesos | null
  /** Sus grupos (vacío mientras cargan o si fallan). */
  grupos: Grupo[]
  error: boolean
}

const Contexto = createContext<Valor>({ accesos: null, grupos: [], error: false })

/**
 * Para «Listas y programas» y la página de un grupo: carga una vez lo que
 * decide quién oye cada audio (y lo repara si no cuadra) y sus grupos.
 */
export function ProveedorAccesos({
  uid,
  children,
}: {
  uid: string
  children: ReactNode
}) {
  const { datos, error } = useMantenerAccesos(uid)
  const [grupos, setGrupos] = useState<Grupo[]>([])
  useEffect(() => escucharMisGrupos(uid, setGrupos, () => setGrupos([])), [uid])
  return (
    <Contexto.Provider value={{ accesos: datos, grupos, error }}>
      {children}
    </Contexto.Provider>
  )
}

export const useAccesos = () => useContext(Contexto)
