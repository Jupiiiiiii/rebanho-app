// Histórico de manejo de um animal (pesagens, vacinas, reprodução) com datas.
import { Link } from 'react-router-dom'
import { useColecao } from '../data/store'
import { useMemo, useState } from 'react'
import type { Animal, Aplicacao, EventoRepro, Pesagem, Vacina } from '../data/types'
import { diasAte, fmtData, fmtNum, porId, rotuloAnimal } from '../util'
import { caminho } from '../data/locais'

export interface ItemHistorico {
  data: string
  icone: string
  texto: string
}

/** Histórico de todos os animais de uma vez (para listas grandes). */
export function useHistoricoTodos() {
  const pesagens = useColecao('pesagens')
  const aplicacoes = useColecao('aplicacoes')
  const eventos = useColecao('eventos')
  const vacinas = useColecao('vacinas')
  const animais = useColecao('animais')
  return useMemo(() => {
    const pPor = new Map<string, Pesagem[]>()
    for (const p of pesagens) pPor.set(p.animalId, [...(pPor.get(p.animalId) ?? []), p])
    const aPor = new Map<string, Aplicacao[]>()
    for (const v of aplicacoes) aPor.set(v.animalId, [...(aPor.get(v.animalId) ?? []), v])
    const ePor = new Map<string, EventoRepro[]>()
    for (const e of eventos) for (const id of new Set([e.femeaId, e.bezerroId].filter(Boolean) as string[])) ePor.set(id, [...(ePor.get(id) ?? []), e])
    const mVac = porId(vacinas)
    const mAn = porId(animais)
    const cache = new Map<string, ItemHistorico[]>()
    return (a: Animal) => {
      let h = cache.get(a.id)
      if (!h) {
        h = montar(a, pPor.get(a.id) ?? [], aPor.get(a.id) ?? [], ePor.get(a.id) ?? [], mVac, mAn)
        cache.set(a.id, h)
      }
      return h
    }
  }, [pesagens, aplicacoes, eventos, vacinas, animais])
}

export function useHistorico() {
  return useHistoricoTodos()
}

function montar(a: Animal, pesList: Pesagem[], apl: Aplicacao[], evs: EventoRepro[], vacinas: Map<string, Vacina>, animais: Map<string, Animal>): ItemHistorico[] {
  {
    const out: ItemHistorico[] = []
    const pes = [...pesList].sort((x, y) => x.data.localeCompare(y.data))
    pes.forEach((p, i) => {
      const dif = i > 0 ? p.pesoKg - pes[i - 1].pesoKg : undefined
      out.push({ data: p.data, icone: '⚖️', texto: `Pesagem: ${fmtNum(p.pesoKg, 1)} kg${dif !== undefined ? ` (${dif >= 0 ? '+' : ''}${fmtNum(dif, 1)})` : ''}${p.obs ? ` · ${p.obs}` : ''}` })
    })
    for (const v of apl)
      out.push({ data: v.data, icone: '💉', texto: `${vacinas.get(v.vacinaId)?.nome ?? 'Vacina'}${v.dose ? ` · ${v.dose}` : ''}${v.proximaDose ? ` · próxima ${fmtData(v.proximaDose)}` : ''}` })
    for (const e of evs) {
      const filho = e.bezerroId && e.bezerroId !== a.id ? ` · ${rotuloAnimal(animais.get(e.bezerroId))}` : ''
      const txt = e.tipo === 'Anotação' ? `Anotação: ${e.codigo ?? e.obs ?? ''}`
        : e.tipo === 'Diagnóstico' ? `Diagnóstico: ${e.resultado ?? ''}${e.diasGestacao ? ` (${e.diasGestacao} d)` : ''}`
        : e.tipo === 'Parto' && e.bezerroId === a.id ? 'Nasceu'
        : e.tipo === 'Desmame' && e.bezerroId === a.id ? `Desmamado${e.pesoKg ? ` com ${fmtNum(e.pesoKg, 1)} kg` : ''}`
        : `${e.tipo}${e.touro ? ` · touro ${e.touro}` : ''}${filho}${e.natimorto ? ' · natimorto' : ''}`
      out.push({ data: e.data, icone: { Cobertura: '❤️', IATF: '💉', Diagnóstico: '🩺', Parto: '🍼', Aborto: '💔', Desmame: '🐮', Anotação: '📝' }[e.tipo], texto: txt })
    }
    return out.sort((x, y) => y.data.localeCompare(x.data))
  }
}

/** Cartão que aparece no manejo ao digitar o brinco. */
export function CartaoHistorico({ a, limite = 8 }: { a: Animal; limite?: number }) {
  const historico = useHistorico()
  const campos = useColecao('campos')
  const categorias = porId(useColecao('categorias'))
  const itens = historico(a)
  return (
    <div className="cartao historico">
      <div className="titulo-linha">
        <strong>{rotuloAnimal(a)}</strong>
        <Link to={`/animais/${a.id}`} className="peq">ficha completa ›</Link>
      </div>
      <p className="sutil">
        {[categorias.get(a.categoriaId ?? '')?.nome, a.sexo === 'F' ? 'Fêmea' : a.sexo === 'M' ? 'Macho' : '',
          caminho(campos.find((c) => c.id === a.campoId), porId(campos)), a.status !== 'Ativo' ? a.status : '']
          .filter(Boolean).join(' · ')}
      </p>
      {itens.length === 0 ? <p className="vazio">Nenhum manejo registrado ainda.</p> : (
        <ul className="linha-tempo">
          {itens.slice(0, limite).map((i, k) => (
            <li key={k}>
              <span className="sutil">{fmtData(i.data)}</span> {i.icone} {i.texto}
              {k === 0 && <small className="sutil"> · há {-diasAte(i.data)} dias</small>}
            </li>
          ))}
          {itens.length > limite && <li className="sutil">… e mais {itens.length - limite} na ficha</li>}
        </ul>
      )}
    </div>
  )
}

/** Linhas de histórico vindas das planilhas antigas (guardadas no campo Obs na importação). */
export function historicoPlanilha(a: Animal): string[] {
  return (a.obs ?? '').split('\n').filter((l) => /^Histórico/.test(l))
}

/** Último manejo do animal + o que tinha antes (abre ao tocar). Usado na lista de animais. */
export function UltimoManejo({ a, itens }: { a: Animal; itens: ItemHistorico[] }) {
  const [aberto, setAberto] = useState(false)
  const antigos = historicoPlanilha(a)
  const [ult, ...antes] = itens
  const temMais = antes.length > 0 || antigos.length > 0
  return (
    <div className="ultimo-manejo">
      {ult ? (
        <p><span className="sutil">Último manejo {fmtData(ult.data)}:</span> {ult.icone} {ult.texto}</p>
      ) : (
        <p className="sutil">Nenhum manejo registrado no app.</p>
      )}
      {temMais && (
        <button className="link peq" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
          {aberto ? '▾ esconder o histórico' : `▸ ver o que tinha antes (${antes.length + antigos.length})`}
        </button>
      )}
      {aberto && (
        <>
          {antes.length > 0 && (
            <ul className="linha-tempo">
              {antes.map((i, k) => <li key={k}><span className="sutil">{fmtData(i.data)}</span> {i.icone} {i.texto}</li>)}
            </ul>
          )}
          {antigos.map((l, k) => (
            <p key={k} className="planilha-antiga">📄 {l.replace(/^Histórico\s*/, '').replace(/^\(([^)]*)\):|^([^:]*):/, (_m, x, y) => `Planilha ${x ?? y}:`)}</p>
          ))}
        </>
      )}
    </div>
  )
}
