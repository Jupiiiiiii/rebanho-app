// Hierarquia de locais: Propriedade > Criadouro > Piquete > Outro.
import type { Opcao } from '../components/Formulario'
import type { Campo, Propriedade } from './types'

export type NivelLocal = 'Criadouro' | 'Piquete' | 'Outro'
export const NIVEIS: NivelLocal[] = ['Criadouro', 'Piquete', 'Outro']

/** Tipos antigos: "Pasto" vira Piquete e "Curral" vira Outro. */
export function nivel(c: Campo): NivelLocal {
  if (c.tipo === 'Pasto') return 'Piquete'
  if (c.tipo === 'Curral' || !c.tipo) return 'Outro'
  return c.tipo
}

export function paiEsperado(n: NivelLocal): NivelLocal | 'Propriedade' {
  return n === 'Criadouro' ? 'Propriedade' : n === 'Piquete' ? 'Criadouro' : 'Piquete'
}

/** Nome completo: "Paiolão › Piquete 3 › Curral". */
export function caminho(c: Campo | undefined, mapa: Map<string, Campo>): string {
  if (!c) return ''
  const partes: string[] = []
  let atual: Campo | undefined = c
  const vistos = new Set<string>()
  while (atual && !vistos.has(atual.id)) {
    vistos.add(atual.id)
    partes.unshift(atual.nome)
    atual = atual.paiId ? mapa.get(atual.paiId) : undefined
  }
  return partes.join(' › ')
}

export interface NoLocal {
  campo: Campo
  profundidade: number
  caminho: string
}

/** Lista em ordem de árvore (pai seguido dos filhos), para tabelas e selects. */
export function arvore(campos: Campo[], propriedades: Propriedade[] = []): NoLocal[] {
  const mapa = new Map(campos.map((c) => [c.id, c]))
  const filhos = new Map<string, Campo[]>()
  const raizes: Campo[] = []
  for (const c of campos) {
    if (c.paiId && mapa.has(c.paiId) && c.paiId !== c.id) {
      const l = filhos.get(c.paiId) ?? []
      l.push(c)
      filhos.set(c.paiId, l)
    } else raizes.push(c)
  }
  const ordemProp = new Map(propriedades.map((p, i) => [p.id, i]))
  const cmp = (a: Campo, b: Campo) =>
    (ordemProp.get(a.propriedadeId ?? '') ?? 99) - (ordemProp.get(b.propriedadeId ?? '') ?? 99) ||
    NIVEIS.indexOf(nivel(a)) - NIVEIS.indexOf(nivel(b)) ||
    a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true })
  const out: NoLocal[] = []
  const vistos = new Set<string>()
  const visitar = (c: Campo, p: number) => {
    if (vistos.has(c.id)) return
    vistos.add(c.id)
    out.push({ campo: c, profundidade: p, caminho: caminho(c, mapa) })
    for (const f of (filhos.get(c.id) ?? []).sort(cmp)) visitar(f, p + 1)
  }
  raizes.sort(cmp).forEach((r) => visitar(r, 0))
  return out
}

/** Opções de select com recuo pela hierarquia. */
export function opcoesLocais(campos: Campo[], filtro?: (c: Campo) => boolean): Opcao[] {
  return arvore(campos)
    .filter((n) => !filtro || filtro(n.campo))
    .map((n) => ({ valor: n.campo.id, rotulo: `${'   '.repeat(n.profundidade)}${n.campo.nome} (${nivel(n.campo)})` }))
}

/** O próprio local e todos os que estão dentro dele. */
export function comDescendentes(id: string, campos: Campo[]): Set<string> {
  const out = new Set([id])
  let mudou = true
  while (mudou) {
    mudou = false
    for (const c of campos) if (c.paiId && out.has(c.paiId) && !out.has(c.id)) { out.add(c.id); mudou = true }
  }
  return out
}
