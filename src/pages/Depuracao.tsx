import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { aparelhoId, aparelhoNome, definirAparelhoNome } from '../data/aparelho'
import { useColecao, useStatus } from '../data/store'
import type { Log, NomeColecao } from '../data/types'
import { porId, rotuloAnimal } from '../util'

const NOMES: Record<string, string> = {
  propriedades: 'Propriedade', campos: 'Campo', especies: 'Espécie', racas: 'Raça', categorias: 'Categoria',
  vacinas: 'Vacina', animais: 'Animal', aplicacoes: 'Vacinação', pesagens: 'Pesagem', eventos: 'Evento reprodutivo',
}
const OP: Record<string, string> = { criar: '🆕 criou', editar: '✏️ editou', excluir: '🗑️ excluiu', put: '✏️ salvar', del: '🗑️ excluir' }

function hora(iso?: string) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
}
function valor(v: unknown) {
  if (v === undefined || v === null || v === '') return '∅'
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}

/** Nome legível do registro (ex.: "Animal Nº 101", "Pesagem de Nº 101"). */
function useRotulo() {
  const animais = porId(useColecao('animais'))
  const cols: Partial<Record<NomeColecao, Map<string, { id: string; nome?: string }>>> = {
    propriedades: porId(useColecao('propriedades')), campos: porId(useColecao('campos')), especies: porId(useColecao('especies')),
    racas: porId(useColecao('racas')), categorias: porId(useColecao('categorias')), vacinas: porId(useColecao('vacinas')),
  }
  const pes = porId(useColecao('pesagens'))
  const apl = porId(useColecao('aplicacoes'))
  return (col: string, id: string) => {
    const tipo = NOMES[col] ?? col
    if (col === 'animais') return `${tipo} ${animais.has(id) ? rotuloAnimal(animais.get(id)) : '(excluído)'}`
    if (col === 'pesagens' || col === 'aplicacoes') {
      const r = (col === 'pesagens' ? pes : apl).get(id)
      return `${tipo}${r ? ' de ' + rotuloAnimal(animais.get(r.animalId)) : ''}`
    }
    const r = cols[col as NomeColecao]?.get(id)
    return `${tipo} ${r?.nome ?? '(excluído)'}`
  }
}

function Entrada({ l, rotulo, meu }: { l: Log; rotulo: string; meu: boolean }) {
  const [aberto, setAberto] = useState(!!l.conflito)
  const atraso = Math.round((new Date(l.enviadoEm).getTime() - new Date(l.quando).getTime()) / 1000)
  return (
    <li className={`log ${l.conflito ? 'conflito' : ''}`}>
      <button type="button" className="log-cab" onClick={() => setAberto(!aberto)}>
        <span className={`aparelho ${meu ? 'meu' : ''}`}>{l.aparelhoNome}</span>
        <span>{OP[l.op]} <strong>{rotulo}</strong></span>
        <span className="sutil">{hora(l.quando)}{l.conflito ? (l.conflito.tipo === 'campos-diferentes' ? ' · 🔀 mesclado' : ' · ⚠️ conflito') : ''}</span>
      </button>
      {aberto && (
        <div className="log-corpo">
          <p className="sutil">
            Feito em {hora(l.quando)} · chegou na nuvem em {hora(l.enviadoEm)}
            {atraso > 60 ? ` (ficou ${atraso >= 3600 ? Math.round(atraso / 3600) + ' h' : Math.round(atraso / 60) + ' min'} guardado offline)` : ''}
            {l.usuario ? ` · ${l.usuario}` : ''}
          </p>
          {l.mudancas.length > 0 && (
            <table className="mini">
              <thead><tr><th>Campo</th><th>Antes</th><th>Depois</th></tr></thead>
              <tbody>
                {l.mudancas.map((m) => (
                  <tr key={m.campo}><td>{m.campo}</td><td>{valor(m.antes)}</td><td>{valor(m.depois)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {l.conflito && (
            <div className="alerta">
              <strong>{l.conflito.tipo === 'campos-diferentes' ? 'Mesclado com' : 'Conflito com'} {l.conflito.outroAparelho ?? 'outro aparelho'}</strong>
              {l.conflito.outroQuando && <> (alterado lá em {hora(l.conflito.outroQuando)})</>}
              <p>{l.conflito.resultado}</p>
              {l.conflito.campos && (
                <table className="mini">
                  <thead><tr><th>Campo</th><th>Original</th><th>Na nuvem (outro)</th><th>Deste aparelho</th></tr></thead>
                  <tbody>
                    {l.conflito.campos.map((c) => (
                      <tr key={c.campo}><td>{c.campo}</td><td>{valor(c.base)}</td><td>{valor(c.nuvem)}</td><td><strong>{valor(c.este)}</strong></td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
          <p className="sutil"><small>Registro {l.col}/{l.docId}</small></p>
        </div>
      )}
    </li>
  )
}

export function Depuracao() {
  const st = useStatus()
  const logs = useColecao('log')
  const rotulo = useRotulo()
  const [nome, setNome] = useState(aparelhoNome())
  const [salvo, setSalvo] = useState(false)
  const [soConflitos, setSoConflitos] = useState(false)
  const [aparelho, setAparelho] = useState('')
  const [limite, setLimite] = useState(100)
  const eu = aparelhoId()

  const aparelhos = useMemo(() => [...new Map(logs.map((l) => [l.aparelhoId, l.aparelhoNome])).entries()], [logs])
  const lista = useMemo(
    () => [...logs]
      .filter((l) => !soConflitos || l.conflito)
      .filter((l) => !aparelho || l.aparelhoId === aparelho)
      .sort((a, b) => b.enviadoEm.localeCompare(a.enviadoEm)),
    [logs, soConflitos, aparelho],
  )
  const conflitos = logs.filter((l) => l.conflito).length

  if (st.modo === 'local') return <section><h1>🐞 Depuração</h1><p>A depuração só funciona com a nuvem ligada.</p></section>

  return (
    <section>
      <p className="migalha"><Link to="/config">Ajustes</Link> ›</p>
      <h1>🐞 Depuração</h1>

      <div className="cartao">
        <h2>Este aparelho</h2>
        <form className="linha-form" onSubmit={(e) => { e.preventDefault(); definirAparelhoNome(nome); setNome(aparelhoNome()); setSalvo(true) }}>
          <input value={nome} onChange={(e) => { setNome(e.target.value); setSalvo(false) }} aria-label="Nome deste aparelho" />
          <button type="submit">{salvo ? '✔ Salvo' : 'Salvar nome'}</button>
        </form>
        <p className="sutil"><small>Dê um nome fácil, como “Tablet da Jupi” ou “Celular do curral”. Ele aparece em cada alteração feita daqui. Código: {eu.slice(0, 8)}</small></p>
        <p>
          {st.semServidor ? '📴 Sem contato com a nuvem agora.' : '☁️ Conectado à nuvem.'}{' '}
          {st.fila?.length ? `⏳ ${st.fila.length} ${st.fila.length === 1 ? 'alteração esperando' : 'alterações esperando'} para enviar.` : '✅ Nada pendente.'}
        </p>
        {!!st.fila?.length && (
          <ul className="lista-simples">
            {st.fila.map((f, i) => (
              <li key={i}>{OP[f.op]} <strong>{rotulo(f.col, f.id)}</strong> <span className="sutil">· {hora(f.quando)}{f.campos.length ? ' · ' + f.campos.join(', ') : ''}</span></li>
            ))}
          </ul>
        )}
      </div>

      <h2>Histórico de alterações</h2>
      <p className="resumo">{logs.length} alterações registradas · {conflitos} com outro aparelho no meio (conflitos ou mesclagens)</p>
      <div className="filtros">
        <select value={aparelho} onChange={(e) => setAparelho(e.target.value)} aria-label="Aparelho">
          <option value="">Todos os aparelhos</option>
          {aparelhos.map(([id, n]) => <option key={id} value={id}>{n}{id === eu ? ' (este)' : ''}</option>)}
        </select>
        <label className="check"><input type="checkbox" checked={soConflitos} onChange={(e) => setSoConflitos(e.target.checked)} /> Só conflitos e mesclagens</label>
      </div>
      {lista.length === 0 ? <p className="vazio">Nada por aqui ainda. As alterações aparecem depois que chegam na nuvem.</p> : (
        <ul className="lista-log">
          {lista.slice(0, limite).map((l) => <Entrada key={l.id} l={l} rotulo={rotulo(l.col, l.docId)} meu={l.aparelhoId === eu} />)}
        </ul>
      )}
      {lista.length > limite && <button className="sec" onClick={() => setLimite(limite + 100)}>Mostrar mais</button>}

      <details className="cartao ajuda">
        <summary>Como ler os conflitos</summary>
        <p><strong>Campos diferentes:</strong> tablet e celular mudaram coisas diferentes do mesmo registro (ex.: um mudou o pasto, outro o nome). As duas mudanças ficam: foi <em>mesclado</em>.</p>
        <p><strong>Mesmo campo:</strong> os dois mudaram o mesmo campo. Fica o valor de quem chegou na nuvem por último, e o outro valor fica guardado aqui no histórico.</p>
        <p><strong>Pesagens e vacinas</strong> nunca entram em conflito: cada lançamento é um registro novo, então os dos dois aparelhos sempre se somam.</p>
      </details>
    </section>
  )
}
