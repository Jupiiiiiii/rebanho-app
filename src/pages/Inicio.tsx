import { useState } from 'react'
import { FichaAnimal } from './Animais'
import { Link } from 'react-router-dom'
import { useColecao, useStatus } from '../data/store'
import { criarCadastrosIniciais } from '../data/sementes'
import { diasAte, fmtData, porId, rotuloAnimal } from '../util'
import { sugerirCategoria } from './Animais'
import { alertasRepro } from '../data/repro'
import { ListaAlertas } from './Reproducao'

function useAgenda() {
  const aplicacoes = useColecao('aplicacoes')
  const animais = useColecao('animais')
  const vacinas = useColecao('vacinas')
  const mAni = porId(animais)
  const mVac = porId(vacinas)
  // Só a aplicação mais recente de cada (animal, vacina) conta.
  const ultima = new Map<string, (typeof aplicacoes)[number]>()
  for (const a of aplicacoes) {
    const k = a.animalId + '|' + a.vacinaId
    const atual = ultima.get(k)
    if (!atual || atual.data < a.data) ultima.set(k, a)
  }
  return [...ultima.values()]
    .filter((a) => a.proximaDose && mAni.get(a.animalId)?.status === 'Ativo')
    .map((a) => ({ ...a, animal: mAni.get(a.animalId)!, vacina: mVac.get(a.vacinaId), dias: diasAte(a.proximaDose!) }))
    .sort((x, y) => x.dias - y.dias)
}

export function Agenda() {
  const itens = useAgenda()
  return (
    <section>
      <h1>📅 Próximas vacinas</h1>
      {itens.length === 0 ? <p className="vazio">Nenhuma dose agendada. A próxima dose é calculada quando a vacina tem “reforço a cada X dias”.</p> : (
        <div className="tabela-rolagem">
          <table>
            <thead><tr><th>Quando</th><th>Animal</th><th>Vacina</th><th /></tr></thead>
            <tbody>
              {itens.map((i) => (
                <tr key={i.id} className={i.dias < 0 ? 'atrasado' : i.dias <= 15 ? 'breve' : ''}>
                  <td>{fmtData(i.proximaDose)}<br /><small>{i.dias < 0 ? `${-i.dias} dias atrasada` : i.dias === 0 ? 'hoje' : `em ${i.dias} dias`}</small></td>
                  <td><Link to={`/animais/${i.animalId}`}>{rotuloAnimal(i.animal)}</Link></td>
                  <td>{i.vacina?.nome ?? '—'}</td>
                  <td><Link className="botao peq" to={`/manejo/vacinacao?animal=${i.animalId}`}>Aplicar</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export function Inicio() {
  const animais = useColecao('animais')
  const categorias = useColecao('categorias')
  const especies = useColecao('especies')
  const pesagens = useColecao('pesagens')
  const agenda = useAgenda()
  const st = useStatus()
  const eventos = useColecao('eventos')
  const alertas = alertasRepro(animais, eventos, categorias)
  const ativos = animais.filter((a) => a.status === 'Ativo')
  const cab = (l: typeof animais) => l.reduce((s, a) => s + (a.tipo === 'Lote' ? a.quantidade ?? 0 : 1), 0)
  const mCat = porId(categorias)
  const porCategoria = new Map<string, number>()
  for (const a of ativos) {
    const n = mCat.get(a.categoriaId ?? '')?.nome ?? 'Sem categoria'
    porCategoria.set(n, (porCategoria.get(n) ?? 0) + (a.tipo === 'Lote' ? a.quantidade ?? 0 : 1))
  }
  const paraAtualizar = ativos.filter((a) => sugerirCategoria(a, categorias))
  const atrasadas = agenda.filter((a) => a.dias < 0).length
  const proximas = agenda.filter((a) => a.dias >= 0 && a.dias <= 30).length
  const pesagens30 = pesagens.filter((p) => diasAte(p.data) >= -30).length

  return (
    <section>
      <h1>Fazenda São Pedro</h1>

      <BuscaBrinco />

      {especies.length === 0 && !(st.modo === 'nuvem' && st.semServidor) && (
        <div className="alerta">
          <strong>Primeiro acesso?</strong> Crie os cadastros básicos (espécies, raças, categorias, vacinas comuns e a propriedade) com um clique. Dá para editar tudo depois.
          <div><button onClick={criarCadastrosIniciais}>Criar cadastros iniciais</button></div>
        </div>
      )}

      <div className="indicadores">
        <Link to="/animais" className="indicador"><b>{cab(ativos)}</b><span>cabeças ativas</span></Link>
        <Link to="/agenda" className={`indicador ${atrasadas ? 'ruim' : ''}`}><b>{atrasadas}</b><span>vacinas atrasadas</span></Link>
        <Link to="/agenda" className="indicador"><b>{proximas}</b><span>vacinas em 30 dias</span></Link>
        <div className="indicador"><b>{pesagens30}</b><span>pesagens no mês</span></div>
      </div>

      <div className="acoes-rapidas">
        <Link to="/manejo/pesagem" className="botao grande">⚖️ Pesar</Link>
        <Link to="/manejo/vacinacao" className="botao grande">💉 Vacinar</Link>
        <Link to="/animais/novo" className="botao grande sec">➕ Animal</Link>
      </div>

      {alertas.length > 0 && (
        <>
          <h2>⚠️ Reprodução: {alertas.length} {alertas.length === 1 ? 'alerta' : 'alertas'}</h2>
          <ListaAlertas alertas={alertas} limite={5} />
        </>
      )}

      {paraAtualizar.length > 0 && (
        <div className="alerta">
          🔄 {paraAtualizar.length} {paraAtualizar.length === 1 ? 'animal precisa' : 'animais precisam'} de atualização de categoria pela idade:{' '}
          {paraAtualizar.slice(0, 8).map((a, i) => (
            <span key={a.id}>{i > 0 && ', '}<Link to={`/animais/${a.id}`}>{rotuloAnimal(a)}</Link></span>
          ))}
          {paraAtualizar.length > 8 && '…'}
        </div>
      )}

      {porCategoria.size > 0 && (
        <>
          <h2>Rebanho por categoria</h2>
          <div className="tabela-rolagem">
            <table>
              <tbody>
                {[...porCategoria.entries()].sort((a, b) => b[1] - a[1]).map(([n, q]) => (
                  <tr key={n}><td>{n}</td><td className="num">{q}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

/** Campo do Início: digita o brinco e mostra a ficha completa do animal. */
function BuscaBrinco() {
  const animais = useColecao('animais')
  const campos = porId(useColecao('campos'))
  const [texto, setTexto] = useState('')
  const [escolhido, setEscolhido] = useState('')
  const t = texto.trim().toLowerCase().replace(/\s+/g, ' ')
  const nucleo = (n?: string) => (n ?? '').toLowerCase().split(' ')[0]
  const achados = t
    ? animais.filter((a) => (a.numero ?? '').toLowerCase() === t || nucleo(a.numero) === t || (a.nome ?? '').toLowerCase() === t)
    : []
  const parecidos = t && !achados.length ? animais.filter((a) => (a.numero ?? '').toLowerCase().startsWith(t)).slice(0, 8) : []
  const a = achados.length === 1 ? achados[0] : achados.find((x) => x.id === escolhido)
  return (
    <div className="cartao busca-inicio">
      <label className="form">
        <span>🔎 Brinco do animal</span>
        <input type="search" value={texto} onChange={(e) => { setTexto(e.target.value); setEscolhido('') }} placeholder="Ex.: 2205 ou 26600 XV" autoComplete="off" />
      </label>
      {achados.length > 1 && (
        <p>Tem {achados.length} com esse número:{' '}
          {achados.map((x) => (
            <button key={x.id} className={`peq ${x.id === escolhido ? '' : 'sec'}`} onClick={() => setEscolhido(x.id)} style={{ marginRight: '0.3rem' }}>
              {x.numero} · {campos.get(x.campoId ?? '')?.nome ?? 'sem local'}{x.status !== 'Ativo' ? ` · ${x.status}` : ''}
            </button>
          ))}
        </p>
      )}
      {parecidos.length > 0 && (
        <p>Você quis dizer:{' '}
          {parecidos.map((x) => <button key={x.id} className="sec peq" onClick={() => setTexto(x.numero ?? '')} style={{ marginRight: '0.3rem' }}>{x.numero}</button>)}
        </p>
      )}
      {t && !achados.length && !parecidos.length && <p className="vazio">Nenhum animal com esse número.</p>}
      {a && <FichaAnimal a={a} naInicio />}
    </div>
  )
}
