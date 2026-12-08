// Histórico de manejo de um animal (pesagens, vacinas, reprodução) com datas.
import { Link } from 'react-router-dom'
import { useColecao } from '../data/store'
import type { Animal } from '../data/types'
import { diasAte, fmtData, fmtNum, porId, rotuloAnimal } from '../util'
import { caminho } from '../data/locais'

export interface ItemHistorico {
  data: string
  icone: string
  texto: string
}

export function useHistorico() {
  const pesagens = useColecao('pesagens')
  const aplicacoes = useColecao('aplicacoes')
  const eventos = useColecao('eventos')
  const vacinas = porId(useColecao('vacinas'))
  const animais = porId(useColecao('animais'))
  return (a: Animal): ItemHistorico[] => {
    const out: ItemHistorico[] = []
    const pes = pesagens.filter((p) => p.animalId === a.id).sort((x, y) => x.data.localeCompare(y.data))
    pes.forEach((p, i) => {
      const dif = i > 0 ? p.pesoKg - pes[i - 1].pesoKg : undefined
      out.push({ data: p.data, icone: '⚖️', texto: `Pesagem: ${fmtNum(p.pesoKg, 1)} kg${dif !== undefined ? ` (${dif >= 0 ? '+' : ''}${fmtNum(dif, 1)})` : ''}${p.obs ? ` · ${p.obs}` : ''}` })
    })
    for (const v of aplicacoes.filter((x) => x.animalId === a.id))
      out.push({ data: v.data, icone: '💉', texto: `${vacinas.get(v.vacinaId)?.nome ?? 'Vacina'}${v.dose ? ` · ${v.dose}` : ''}${v.proximaDose ? ` · próxima ${fmtData(v.proximaDose)}` : ''}` })
    for (const e of eventos.filter((x) => x.femeaId === a.id || x.bezerroId === a.id)) {
      const filho = e.bezerroId && e.bezerroId !== a.id ? ` · ${rotuloAnimal(animais.get(e.bezerroId))}` : ''
      const txt = e.tipo === 'Diagnóstico' ? `Diagnóstico: ${e.resultado ?? ''}${e.diasGestacao ? ` (${e.diasGestacao} d)` : ''}`
        : e.tipo === 'Parto' && e.bezerroId === a.id ? 'Nasceu'
        : e.tipo === 'Desmame' && e.bezerroId === a.id ? `Desmamado${e.pesoKg ? ` com ${fmtNum(e.pesoKg, 1)} kg` : ''}`
        : `${e.tipo}${e.touro ? ` · touro ${e.touro}` : ''}${filho}${e.natimorto ? ' · natimorto' : ''}`
      out.push({ data: e.data, icone: { Cobertura: '❤️', IATF: '💉', Diagnóstico: '🩺', Parto: '🍼', Aborto: '💔', Desmame: '🐮' }[e.tipo], texto: txt })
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
