// Fase do animal pela idade, peso e gestação (regra da Jupi):
//   até 12 meses: bezerro / bezerra
//   12 a 24 meses: garrote (macho) / novilha (fêmea)
//   fêmea com 24+ meses, 300+ kg e pelo menos uma gestação: vaca
//   macho com 24+ meses e 300+ kg: boi para venda
// Sem data de nascimento, vale a categoria do cadastro.
import { useMemo } from 'react'
import { useColecao } from './store'
import type { Animal } from './types'
import { idadeMeses, porId } from '../util'

export type Fase = 'Bezerro' | 'Bezerra' | 'Garrote' | 'Novilha' | 'Vaca' | 'Boi para venda'
export const ORDEM_FASES: Fase[] = ['Bezerro', 'Bezerra', 'Garrote', 'Novilha', 'Vaca', 'Boi para venda']
export const PESO_ADULTO = 300

export interface InfoFase {
  fase?: Fase
  automatica: boolean // calculada pela idade (true) ou só pelo cadastro (false)
  idade?: number
  peso?: number
  gestacao: boolean
  falta?: string // o que falta para passar de fase
}

export function calcularFase(a: Animal, peso: number | undefined, gestacao: boolean, categoria?: string): InfoFase {
  const idade = idadeMeses(a.nascimento)
  const base = { idade, peso, gestacao }
  if (idade === undefined || !a.sexo) {
    const c = (categoria ?? '').toLowerCase()
    const fase: Fase | undefined = c.startsWith('bezerra') ? 'Bezerra' : c.startsWith('bezerro') ? 'Bezerro'
      : c.startsWith('garrote') ? 'Garrote' : c.startsWith('novilh') ? 'Novilha' : c.startsWith('vaca') ? 'Vaca'
      : c.startsWith('boi') ? 'Boi para venda' : gestacao && a.sexo === 'F' ? 'Vaca' : undefined
    return { ...base, fase, automatica: false }
  }
  const M = a.sexo === 'M'
  if (idade < 12) return { ...base, fase: M ? 'Bezerro' : 'Bezerra', automatica: true }
  if (M) {
    if (idade >= 24 && (peso ?? 0) >= PESO_ADULTO) return { ...base, fase: 'Boi para venda', automatica: true }
    return { ...base, fase: 'Garrote', automatica: true, falta: idade < 24 ? undefined : peso === undefined ? 'sem pesagem' : `falta ${Math.ceil(PESO_ADULTO - peso)} kg` }
  }
  if (idade >= 24 && (peso ?? 0) >= PESO_ADULTO && gestacao) return { ...base, fase: 'Vaca', automatica: true }
  // Quem já está cadastrada como vaca continua vaca (não volta a ser novilha)
  if (idade >= 24 && (categoria ?? '').toLowerCase().startsWith('vaca')) return { ...base, fase: 'Vaca', automatica: true }
  // Vaca que já pariu continua vaca mesmo sem pesagem recente
  if (idade >= 24 && gestacao && peso === undefined) return { ...base, fase: 'Vaca', automatica: true }
  const falta = idade < 24 ? undefined
    : [!gestacao && 'sem prenhez', peso === undefined ? 'sem pesagem' : peso < PESO_ADULTO && `falta ${Math.ceil(PESO_ADULTO - peso)} kg`].filter(Boolean).join(', ')
  return { ...base, fase: 'Novilha', automatica: true, falta: falta || undefined }
}

/** Fase de todos os animais, calculada de uma vez. */
export function useFases() {
  const pesagens = useColecao('pesagens')
  const eventos = useColecao('eventos')
  const categorias = useColecao('categorias')
  return useMemo(() => {
    const ultimoPeso = new Map<string, { data: string; kg: number }>()
    for (const p of pesagens) {
      const u = ultimoPeso.get(p.animalId)
      if (!u || p.data > u.data) ultimoPeso.set(p.animalId, { data: p.data, kg: p.pesoKg })
    }
    const prenhou = new Set<string>()
    for (const e of eventos) {
      if (e.tipo === 'Parto' || e.tipo === 'Aborto' || (e.tipo === 'Diagnóstico' && e.resultado === 'Prenha')) prenhou.add(e.femeaId)
    }
    const mCat = porId(categorias)
    const cache = new Map<string, InfoFase>()
    return (a: Animal) => {
      let f = cache.get(a.id)
      if (!f) {
        f = calcularFase(a, ultimoPeso.get(a.id)?.kg, prenhou.has(a.id), mCat.get(a.categoriaId ?? '')?.nome)
        cache.set(a.id, f)
      }
      return f
    }
  }, [pesagens, eventos, categorias])
}
