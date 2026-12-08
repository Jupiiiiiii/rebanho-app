// Camada de dados do app.
//
// Tudo que as telas leem vem de um cache em memória (por coleção). Quem enche
// esse cache é um "backend":
//   - nuvem (Firebase/Firestore): grava primeiro no aparelho (IndexedDB) e o
//     próprio Firestore envia para a nuvem quando a internet voltar;
//   - local (Dexie/IndexedDB): usado quando o Firebase ainda não foi
//     configurado. Os dados ficam só neste aparelho.
import { useSyncExternalStore } from 'react'
import type { Colecoes, NomeColecao } from './types'
import { COLECOES } from './types'

export type Modo = 'nuvem' | 'local'

export interface StatusSync {
  modo: Modo
  online: boolean
  pendentes: boolean // há alterações feitas offline ainda não enviadas
  fila?: { col: string; id: string; op: string; quando: string; campos: string[] }[]
  carregado: boolean
  usuario: string | null // e-mail de quem está logado (modo nuvem)
  precisaLogin: boolean
  semServidor?: boolean // ainda não confirmou contato com a nuvem (sinal fraco ou offline)
  erro?: string
}

export interface Backend {
  put(col: NomeColecao, id: string, dados: object): void
  remove(col: NomeColecao, id: string): void
  login?(email: string, senha: string): Promise<void>
  criarConta?(email: string, senha: string): Promise<void>
  logout?(): Promise<void>
}

type Ouvinte = () => void
const ouvintes = new Set<Ouvinte>()
const cache: { [K in NomeColecao]: Colecoes[K][] } = Object.fromEntries(
  COLECOES.map((c) => [c, []]),
) as never

let status: StatusSync = {
  modo: 'local',
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  pendentes: false,
  carregado: false,
  usuario: null,
  precisaLogin: false,
}

let backend: Backend | null = null

function avisar() {
  ouvintes.forEach((o) => o())
}

function assinar(o: Ouvinte) {
  ouvintes.add(o)
  return () => ouvintes.delete(o)
}

// ---- usado pelos backends ----
export function definirBackend(b: Backend) {
  backend = b
}

export function atualizarColecao<K extends NomeColecao>(col: K, itens: Colecoes[K][]) {
  ;(cache as Record<string, unknown[]>)[col] = itens
  avisar()
}

export function atualizarStatus(parcial: Partial<StatusSync>) {
  status = { ...status, ...parcial }
  avisar()
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => atualizarStatus({ online: true }))
  window.addEventListener('offline', () => atualizarStatus({ online: false }))
}

// ---- usado pelas telas ----
export function useColecao<K extends NomeColecao>(col: K): Colecoes[K][] {
  return useSyncExternalStore(assinar, () => cache[col])
}

export function useStatus(): StatusSync {
  return useSyncExternalStore(assinar, () => status)
}

export function lerColecao<K extends NomeColecao>(col: K): Colecoes[K][] {
  return cache[col]
}

export function novoId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
}

/** Remove campos vazios para não guardar lixo no banco. */
function limpar(obj: Record<string, unknown>) {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v))) continue
    out[k] = v
  }
  return out
}

/** Cria ou atualiza um registro. Funciona offline: nunca espera a rede. */
export function salvar<K extends NomeColecao>(
  col: K,
  dados: Omit<Colecoes[K], 'id' | 'atualizadoEm'> & { id?: string },
): string {
  const id = dados.id || novoId()
  const registro = limpar({ ...dados, id, atualizadoEm: new Date().toISOString() })
  backend?.put(col, id, registro)
  return id
}

export function excluir(col: NomeColecao, id: string) {
  backend?.remove(col, id)
}

export function getBackend() {
  return backend
}
