// Regras da reprodução (fazenda de cria): situação de cada matriz e alertas.
import type { Animal, Categoria, EventoRepro } from './types'
import { diasAte, hoje, idadeMeses, somarDias } from '../util'

export const GESTACAO_DIAS = 290 // média de zebuínos (Nelore ~ 290–295 dias)
export const DIAGNOSTICO_APOS = 30 // dias após cobertura/IATF para o toque/ultrassom
export const VAZIA_LIMITE = 120 // dias após o parto sem emprenhar = atenção
export const DESMAME_MESES = 7
export const IDADE_COBERTURA_NOVILHA = 24 // meses

export type Situacao = 'Prenha' | 'Coberta' | 'Vazia' | 'Parida' | 'Novilha' | 'Novilha a cobrir'

export interface Matriz {
  animal: Animal
  situacao: Situacao
  ultimoParto?: EventoRepro
  ultimaCobertura?: EventoRepro
  ultimoDiagnostico?: EventoRepro
  previsaoParto?: string
  diasVazia?: number // desde o último parto (ou desde o diagnóstico vazio)
  diasDesdeCobertura?: number
  partos: number
  bezerroAoPe?: Animal
  intervaloPartosDias?: number // IEP: média entre partos
}

const ord = (a: EventoRepro, b: EventoRepro) => a.data.localeCompare(b.data)
const diasEntre = (a: string, b: string) => Math.round((new Date(b + 'T12:00').getTime() - new Date(a + 'T12:00').getTime()) / 86400000)

export function ehMatriz(a: Animal) {
  return a.tipo === 'Numerado' && a.sexo === 'F' && a.status === 'Ativo' && (idadeMeses(a.nascimento) ?? 99) >= 12
}

export function bezerrosDe(mae: Animal, animais: Animal[]) {
  return animais.filter((b) => b.maeId === mae.id || (!!mae.numero && b.mae === mae.numero && !b.maeId))
}

export function desmamado(b: Animal, eventos: EventoRepro[]) {
  return eventos.some((e) => e.tipo === 'Desmame' && e.bezerroId === b.id)
}

/** Vaca adulta pelo cadastro (categoria com "vaca" no nome). */
export function ehVaca(a: Animal, categorias?: Categoria[]) {
  const c = categorias?.find((x) => x.id === a.categoriaId)
  return !!c && /vaca/i.test(c.nome)
}

export function situacaoMatriz(a: Animal, eventos: EventoRepro[], animais: Animal[], categorias?: Categoria[]): Matriz {
  const ev = eventos.filter((e) => e.femeaId === a.id).sort(ord)
  const partos = ev.filter((e) => e.tipo === 'Parto' || e.tipo === 'Aborto')
  const ultimoParto = [...partos].reverse().find((e) => e.tipo === 'Parto') 
  const ultimoFim = partos[partos.length - 1] // parto ou aborto encerra a gestação
  const depois = (e: EventoRepro) => !ultimoFim || e.data > ultimoFim.data
  const ultimaCobertura = [...ev].reverse().find((e) => (e.tipo === 'Cobertura' || e.tipo === 'IATF') && depois(e))
  const ultimoDiagnostico = [...ev].reverse().find((e) => e.tipo === 'Diagnóstico' && depois(e))
  const ap = ev.filter((e) => e.tipo === 'Parto')
  const intervaloPartosDias = ap.length >= 2 ? Math.round(diasEntre(ap[0].data, ap[ap.length - 1].data) / (ap.length - 1)) : undefined

  const filhos = bezerrosDe(a, animais).filter((b) => b.status === 'Ativo' && !desmamado(b, eventos))
  const bezerroAoPe = filhos.sort((x, y) => (y.nascimento ?? '').localeCompare(x.nascimento ?? ''))[0]

  let situacao: Situacao
  let previsaoParto: string | undefined
  const prenhaPeloDiag = ultimoDiagnostico?.resultado === 'Prenha' && (!ultimaCobertura || ultimoDiagnostico.data >= ultimaCobertura.data)
  if (prenhaPeloDiag) {
    situacao = 'Prenha'
    if (ultimoDiagnostico!.diasGestacao) previsaoParto = somarDias(ultimoDiagnostico!.data, GESTACAO_DIAS - ultimoDiagnostico!.diasGestacao)
    else if (ultimaCobertura) previsaoParto = somarDias(ultimaCobertura.data, GESTACAO_DIAS)
  } else if (ultimaCobertura && (!ultimoDiagnostico || ultimoDiagnostico.data < ultimaCobertura.data)) {
    situacao = 'Coberta'
    previsaoParto = somarDias(ultimaCobertura.data, GESTACAO_DIAS)
  } else if (ultimoParto && !ultimoDiagnostico && diasEntre(ultimoParto.data, hoje()) < 60) {
    situacao = 'Parida'
  } else if (!partos.length && !ultimoDiagnostico && !ehVaca(a, categorias)) {
    // Sem data de nascimento não dá para saber se já passou da idade de cobrir.
    situacao = (idadeMeses(a.nascimento) ?? 0) >= IDADE_COBERTURA_NOVILHA ? 'Novilha a cobrir' : 'Novilha'
  } else {
    situacao = 'Vazia'
  }
  const refVazia = ultimoFim?.data
  return {
    animal: a,
    situacao,
    ultimoParto,
    ultimaCobertura,
    ultimoDiagnostico,
    previsaoParto,
    diasVazia: situacao === 'Vazia' || situacao === 'Parida' ? (refVazia ? diasEntre(refVazia, hoje()) : undefined) : undefined,
    diasDesdeCobertura: ultimaCobertura ? diasEntre(ultimaCobertura.data, hoje()) : undefined,
    partos: ap.length,
    bezerroAoPe,
    intervaloPartosDias,
  }
}

export interface Alerta {
  tipo: 'parto' | 'diagnostico' | 'vazia' | 'desmame' | 'novilha'
  nivel: 'urgente' | 'atencao' | 'info'
  animal: Animal
  texto: string
  quando?: string
}

export function alertasRepro(animais: Animal[], eventos: EventoRepro[], categorias?: Categoria[]): Alerta[] {
  const out: Alerta[] = []
  for (const a of animais.filter(ehMatriz)) {
    const m = situacaoMatriz(a, eventos, animais, categorias)
    if (m.situacao === 'Prenha' && m.previsaoParto) {
      const d = diasAte(m.previsaoParto)
      if (d <= 30) out.push({ tipo: 'parto', nivel: d < 0 ? 'urgente' : 'atencao', animal: a, quando: m.previsaoParto,
        texto: d < 0 ? `parto previsto há ${-d} dias` : d === 0 ? 'parto previsto para hoje' : `parto previsto em ${d} dias` })
    }
    if (m.situacao === 'Coberta' && (m.diasDesdeCobertura ?? 0) >= DIAGNOSTICO_APOS)
      out.push({ tipo: 'diagnostico', nivel: 'atencao', animal: a, texto: `coberta há ${m.diasDesdeCobertura} dias, falta o diagnóstico de prenhez` })
    if ((m.situacao === 'Vazia' || m.situacao === 'Parida') && (m.diasVazia ?? 0) > VAZIA_LIMITE)
      out.push({ tipo: 'vazia', nivel: (m.diasVazia ?? 0) > 180 ? 'urgente' : 'atencao', animal: a, texto: `vazia há ${m.diasVazia} dias desde o último parto` })
    if (m.situacao === 'Novilha a cobrir')
      out.push({ tipo: 'novilha', nivel: 'info', animal: a, texto: `novilha com ${idadeMeses(a.nascimento)} meses, ainda sem cobertura` })
  }
  for (const b of animais) {
    if (b.status !== 'Ativo' || b.tipo !== 'Numerado' || !(b.maeId || b.mae)) continue
    const m = idadeMeses(b.nascimento)
    if (m !== undefined && m >= DESMAME_MESES && m < 14 && !desmamado(b, eventos))
      out.push({ tipo: 'desmame', nivel: m >= 9 ? 'urgente' : 'atencao', animal: b, texto: `bezerro com ${m} meses, pronto para desmamar` })
  }
  const peso = { urgente: 0, atencao: 1, info: 2 }
  return out.sort((x, y) => peso[x.nivel] - peso[y.nivel])
}
