import type { Animal, Pesagem } from './data/types'

export const hoje = () => new Date().toISOString().slice(0, 10)

export function somarDias(dataISO: string, dias: number) {
  const d = new Date(dataISO + 'T12:00:00')
  d.setDate(d.getDate() + dias)
  return d.toISOString().slice(0, 10)
}

export function diasAte(dataISO: string) {
  const a = new Date(hoje() + 'T12:00:00').getTime()
  const b = new Date(dataISO + 'T12:00:00').getTime()
  return Math.round((b - a) / 86400000)
}

export function fmtData(d?: string) {
  if (!d) return '—'
  const [a, m, dia] = d.slice(0, 10).split('-')
  return `${dia}/${m}/${a}`
}

export function fmtNum(n?: number, casas = 0) {
  if (n === undefined || n === null || Number.isNaN(n)) return '—'
  return n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
}

export function idadeMeses(nascimento?: string) {
  if (!nascimento) return undefined
  const n = new Date(nascimento + 'T12:00:00')
  const h = new Date()
  return (h.getFullYear() - n.getFullYear()) * 12 + (h.getMonth() - n.getMonth()) - (h.getDate() < n.getDate() ? 1 : 0)
}

export function fmtIdade(nascimento?: string) {
  const m = idadeMeses(nascimento)
  if (m === undefined) return '—'
  if (m < 12) return `${m} ${m === 1 ? 'mês' : 'meses'}`
  const a = Math.floor(m / 12)
  const r = m % 12
  return `${a} ${a === 1 ? 'ano' : 'anos'}${r ? ` e ${r} m` : ''}`
}

export function rotuloAnimal(a?: Animal) {
  if (!a) return '(animal removido)'
  if (a.tipo === 'Lote') return `Lote ${a.nome || a.numero || ''} (${a.quantidade ?? '?'} cab.)`
  return [a.numero ? `Nº ${a.numero}` : '', a.nome].filter(Boolean).join(' · ') || 'Sem número'
}

export function porId<T extends { id: string }>(itens: T[]) {
  return new Map(itens.map((i) => [i.id, i]))
}

/** Ganho médio diário (kg/dia) entre a primeira e a última pesagem. */
export function gmd(pesagens: Pesagem[]) {
  if (pesagens.length < 2) return undefined
  const ord = [...pesagens].sort((a, b) => a.data.localeCompare(b.data))
  const p0 = ord[0]
  const p1 = ord[ord.length - 1]
  const dias = (new Date(p1.data).getTime() - new Date(p0.data).getTime()) / 86400000
  if (dias <= 0) return undefined
  return (p1.pesoKg - p0.pesoKg) / dias
}

export function normalizar(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}
