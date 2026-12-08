import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { comDescendentes, opcoesLocais } from '../data/locais'
import {
  alertasRepro, bezerrosDe, desmamado, DESMAME_MESES, ehMatriz, GESTACAO_DIAS, situacaoMatriz, type Alerta, type Situacao,
} from '../data/repro'
import { excluir, salvar, useColecao } from '../data/store'
import type { Animal, EventoRepro } from '../data/types'
import { diasAte, fmtData, fmtIdade, fmtNum, hoje, idadeMeses, porId, rotuloAnimal } from '../util'

const ICONE: Record<Alerta['tipo'], string> = { parto: '🍼', diagnostico: '🩺', vazia: '⏳', desmame: '🐮', novilha: '🌱' }
const COR_SIT: Record<Situacao, string> = {
  Prenha: 'Ativo', Coberta: 'pend', Vazia: 'Morto', Parida: 'Vendido', Novilha: 'neutro', 'Novilha a cobrir': 'pend',
}

export function ListaAlertas({ alertas, limite }: { alertas: Alerta[]; limite?: number }) {
  if (!alertas.length) return <p className="vazio">Nenhum alerta. 🎉</p>
  return (
    <ul className="lista-alertas">
      {alertas.slice(0, limite ?? alertas.length).map((a, i) => (
        <li key={i} className={a.nivel}>
          <span>{ICONE[a.tipo]}</span>
          <Link to={`/animais/${a.animal.id}`}><strong>{rotuloAnimal(a.animal)}</strong></Link>
          <span>{a.texto}</span>
        </li>
      ))}
      {limite && alertas.length > limite && <li className="info"><Link to="/reproducao">e mais {alertas.length - limite}…</Link></li>}
    </ul>
  )
}

export function Reproducao() {
  const animais = useColecao('animais')
  const eventos = useColecao('eventos')
  const categorias = useColecao('categorias')
  const [filtro, setFiltro] = useState<Situacao | ''>('')
  const matrizes = useMemo(
    () => animais.filter(ehMatriz).map((a) => situacaoMatriz(a, eventos, animais, categorias))
      .sort((x, y) => (x.animal.numero ?? '').localeCompare(y.animal.numero ?? '', 'pt-BR', { numeric: true })),
    [animais, eventos],
  )
  const alertas = useMemo(() => alertasRepro(animais, eventos, categorias), [animais, eventos, categorias])
  const conta = (s: Situacao) => matrizes.filter((m) => m.situacao === s).length
  const prenhas = conta('Prenha')
  const diagnosticadas = matrizes.filter((m) => m.ultimoDiagnostico).length
  const lista = matrizes.filter((m) => !filtro || m.situacao === filtro)

  return (
    <section>
      <h1>🐄 Reprodução</h1>
      <div className="indicadores">
        <div className="indicador"><b>{matrizes.length}</b><span>matrizes (fêmeas ≥ 12 meses)</span></div>
        <button className="indicador" onClick={() => setFiltro('Prenha')}><b>{prenhas}</b><span>prenhas</span></button>
        <button className="indicador" onClick={() => setFiltro('Coberta')}><b>{conta('Coberta')}</b><span>cobertas, sem diagnóstico</span></button>
        <button className={`indicador ${conta('Vazia') ? 'ruim' : ''}`} onClick={() => setFiltro('Vazia')}><b>{conta('Vazia')}</b><span>vazias</span></button>
        <div className="indicador"><b>{diagnosticadas ? fmtNum((prenhas / diagnosticadas) * 100) + '%' : '—'}</b><span>taxa de prenhez (diagnosticadas)</span></div>
      </div>

      <div className="acoes-rapidas quebra">
        <Link to="/reproducao/cobertura" className="botao">❤️ Cobertura / IATF</Link>
        <Link to="/reproducao/diagnostico" className="botao">🩺 Diagnóstico</Link>
        <Link to="/reproducao/parto" className="botao">🍼 Parto</Link>
        <Link to="/reproducao/desmame" className="botao">🐮 Desmame</Link>
      </div>

      <h2>⚠️ Alertas ({alertas.length})</h2>
      <ListaAlertas alertas={alertas} />

      <div className="titulo-linha">
        <h2>Matrizes</h2>
        <select value={filtro} onChange={(e) => setFiltro(e.target.value as Situacao | '')} aria-label="Situação" style={{ width: 'auto' }}>
          <option value="">Todas</option>
          {(['Prenha', 'Coberta', 'Parida', 'Vazia', 'Novilha a cobrir', 'Novilha'] as Situacao[]).map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      {lista.length === 0 ? <p className="vazio">Nenhuma matriz. Cadastre fêmeas com sexo e data de nascimento em Animais.</p> : (
        <div className="tabela-rolagem">
          <table>
            <thead><tr><th>Vaca</th><th>Situação</th><th>Previsão de parto</th><th>Bezerro ao pé</th><th>Partos</th></tr></thead>
            <tbody>
              {lista.map((m) => (
                <tr key={m.animal.id}>
                  <td><Link to={`/animais/${m.animal.id}`}>{rotuloAnimal(m.animal)}</Link></td>
                  <td>
                    <span className={`selo ${COR_SIT[m.situacao]}`}>{m.situacao}</span>
                    {m.diasVazia !== undefined && <small className="sutil"> há {m.diasVazia} d</small>}
                  </td>
                  <td>{m.previsaoParto ? <>{fmtData(m.previsaoParto)} <small className="sutil">({diasAte(m.previsaoParto)} d)</small></> : '—'}</td>
                  <td>{m.bezerroAoPe ? <Link to={`/animais/${m.bezerroAoPe.id}`}>{rotuloAnimal(m.bezerroAoPe)}</Link> : '—'}</td>
                  <td className="num">{m.partos}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="sutil"><small>Previsão de parto = cobertura/IATF + {GESTACAO_DIAS} dias (ou pelos dias de gestação informados no diagnóstico).</small></p>
    </section>
  )
}

function Migalha() {
  return <p className="migalha"><Link to="/reproducao">Reprodução</Link> ›</p>
}

function useMatrizes() {
  const animais = useColecao('animais')
  const eventos = useColecao('eventos')
  const categorias = useColecao('categorias')
  return useMemo(() => animais.filter(ehMatriz).map((a) => situacaoMatriz(a, eventos, animais, categorias)), [animais, eventos, categorias])
}

export function RegistrarCobertura() {
  const matrizes = useMatrizes()
  const campos = useColecao('campos')
  const [data, setData] = useState(hoje())
  const [tipo, setTipo] = useState<'Cobertura' | 'IATF'>('IATF')
  const [touro, setTouro] = useState('')
  const [campoId, setCampoId] = useState('')
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [ok, setOk] = useState('')
  const disponiveis = matrizes
    .filter((m) => m.situacao !== 'Prenha')
    .filter((m) => !campoId || comDescendentes(campoId, campos).has(m.animal.campoId ?? ''))
  const alternar = (id: string) => setMarcadas((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  return (
    <section>
      <Migalha />
      <h1>❤️ Cobertura / IATF</h1>
      {ok && <p className="sucesso">✔ {ok}</p>}
      <form className="form" onSubmit={(e) => {
        e.preventDefault()
        for (const id of marcadas) salvar('eventos', { tipo, femeaId: id, data, touro })
        setOk(`${tipo} registrada em ${marcadas.size} ${marcadas.size === 1 ? 'vaca' : 'vacas'}.`)
        setMarcadas(new Set()); window.scrollTo({ top: 0 })
      }}>
        <div className="cartao grade">
          <label><span>Tipo</span>
            <select value={tipo} onChange={(e) => setTipo(e.target.value as 'Cobertura' | 'IATF')}>
              <option value="IATF">IATF / inseminação</option>
              <option value="Cobertura">Monta natural (touro)</option>
            </select>
          </label>
          <label><span>Data</span><input type="date" value={data} onChange={(e) => setData(e.target.value)} required /></label>
          <label><span>{tipo === 'IATF' ? 'Touro do sêmen' : 'Touro'}</span><input value={touro} onChange={(e) => setTouro(e.target.value)} /></label>
          <label><span>Filtrar por local</span>
            <select value={campoId} onChange={(e) => setCampoId(e.target.value)}>
              <option value="">Todos</option>
              {opcoesLocais(campos).map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
            </select>
          </label>
        </div>
        <ul className="lista-marcar">
          {disponiveis.map((m) => (
            <li key={m.animal.id}><label>
              <input type="checkbox" checked={marcadas.has(m.animal.id)} onChange={() => alternar(m.animal.id)} />
              <span>{rotuloAnimal(m.animal)}</span>
              <span className="sutil">{m.situacao}{m.bezerroAoPe ? ' · com bezerro' : ''}</span>
            </label></li>
          ))}
          {!disponiveis.length && <li className="vazio" style={{ padding: '0.8rem' }}>Nenhuma fêmea disponível (prenhas não aparecem).</li>}
        </ul>
        <div className="barra-fixa">
          <span>{marcadas.size} selecionadas</span>
          <button type="submit" disabled={!marcadas.size}>Registrar</button>
        </div>
      </form>
    </section>
  )
}

export function RegistrarDiagnostico() {
  const matrizes = useMatrizes()
  const [data, setData] = useState(hoje())
  const [feitos, setFeitos] = useState<Record<string, string>>({})
  const [dias, setDias] = useState<Record<string, string>>({})
  const [todas, setTodas] = useState(false)
  const lista = matrizes.filter((m) => feitos[m.animal.id] || (todas ? m.situacao !== 'Novilha' : m.situacao === 'Coberta'))

  const marcar = (a: Animal, resultado: 'Prenha' | 'Vazia') => {
    const d = Number(dias[a.id])
    salvar('eventos', { tipo: 'Diagnóstico', femeaId: a.id, data, resultado, diasGestacao: resultado === 'Prenha' && d > 0 ? d : undefined })
    setFeitos((f) => ({ ...f, [a.id]: resultado }))
  }

  return (
    <section>
      <Migalha />
      <h1>🩺 Diagnóstico de prenhez</h1>
      <div className="cartao grade form">
        <label><span>Data do diagnóstico</span><input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
        <label className="check"><input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} /> Mostrar todas as vacas, não só as cobertas</label>
      </div>
      {lista.length === 0 ? <p className="vazio">Nenhuma vaca coberta esperando diagnóstico.</p> : (
        <ul className="lista-diag">
          {lista.map((m) => (
            <li key={m.animal.id}>
              <div>
                <strong>{rotuloAnimal(m.animal)}</strong>
                <small className="sutil">{m.ultimaCobertura ? `${m.ultimaCobertura.tipo} em ${fmtData(m.ultimaCobertura.data)} (${m.diasDesdeCobertura} d)` : m.situacao}</small>
              </div>
              {feitos[m.animal.id] ? <span className={`selo ${feitos[m.animal.id] === 'Prenha' ? 'Ativo' : 'Morto'}`}>✔ {feitos[m.animal.id]}</span> : (
                <div className="diag-botoes">
                  <input inputMode="numeric" placeholder="dias gest." value={dias[m.animal.id] ?? ''} onChange={(e) => setDias({ ...dias, [m.animal.id]: e.target.value })} aria-label="Dias de gestação" />
                  <button className="peq" onClick={() => marcar(m.animal, 'Prenha')}>Prenha</button>
                  <button className="perigo peq" onClick={() => marcar(m.animal, 'Vazia')}>Vazia</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="sutil"><small>“Dias de gestação” é opcional: se o veterinário informar, a previsão de parto fica mais precisa.</small></p>
    </section>
  )
}

export function RegistrarParto() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const animais = useColecao('animais')
  const matrizes = useMatrizes()
  const [femeaId, setFemeaId] = useState(params.get('femea') ?? '')
  const [data, setData] = useState(hoje())
  const [tipo, setTipo] = useState<'Parto' | 'Aborto'>('Parto')
  const [natimorto, setNatimorto] = useState(false)
  const [numero, setNumero] = useState('')
  const [sexo, setSexo] = useState<'M' | 'F' | ''>('')
  const [peso, setPeso] = useState('')
  const [erro, setErro] = useState('')
  const ordenadas = [...matrizes].sort((a, b) => (a.situacao === 'Prenha' ? -1 : 1) - (b.situacao === 'Prenha' ? -1 : 1))
  const mae = animais.find((a) => a.id === femeaId)

  const registrar = (e: React.FormEvent) => {
    e.preventDefault()
    if (!mae) return setErro('Escolha a vaca.')
    if (tipo === 'Parto' && !natimorto && numero && animais.some((a) => a.numero === numero && a.status === 'Ativo'))
      return setErro(`Já existe um animal ativo com o número ${numero}.`)
    let bezerroId: string | undefined
    const kg = Number(peso.replace(',', '.'))
    if (tipo === 'Parto' && !natimorto) {
      bezerroId = salvar('animais', {
        tipo: 'Numerado', numero: numero || undefined, nome: numero ? undefined : `Bezerro(a) de ${mae.numero ?? mae.nome}`,
        sexo, nascimento: data, especieId: mae.especieId, propriedadeId: mae.propriedadeId, campoId: mae.campoId,
        mae: mae.numero, maeId: mae.id, status: 'Ativo',
      })
      if (kg > 0) salvar('pesagens', { animalId: bezerroId, data, pesoKg: kg, obs: 'Peso ao nascer' })
    }
    salvar('eventos', { tipo, femeaId: mae.id, data, bezerroId, natimorto: natimorto || undefined, pesoKg: kg > 0 ? kg : undefined })
    nav(bezerroId ? `/animais/${bezerroId}` : `/animais/${mae.id}`)
  }

  return (
    <section>
      <Migalha />
      <h1>🍼 Parto</h1>
      <form className="cartao form" onSubmit={registrar}>
        <div className="grade">
          <label><span>Vaca *</span>
            <select value={femeaId} onChange={(e) => setFemeaId(e.target.value)} required>
              <option value="">—</option>
              {ordenadas.map((m) => <option key={m.animal.id} value={m.animal.id}>{rotuloAnimal(m.animal)} · {m.situacao}{m.previsaoParto ? ` (prev. ${fmtData(m.previsaoParto)})` : ''}</option>)}
            </select>
          </label>
          <label><span>O que aconteceu</span>
            <select value={tipo} onChange={(e) => setTipo(e.target.value as 'Parto' | 'Aborto')}>
              <option value="Parto">Parto</option><option value="Aborto">Aborto</option>
            </select>
          </label>
          <label><span>Data</span><input type="date" value={data} onChange={(e) => setData(e.target.value)} required /></label>
          {tipo === 'Parto' && <label className="check"><input type="checkbox" checked={natimorto} onChange={(e) => setNatimorto(e.target.checked)} /> Bezerro nasceu morto</label>}
        </div>
        {tipo === 'Parto' && !natimorto && (
          <>
            <h2>Bezerro</h2>
            <div className="grade">
              <label><span>Número / brinco</span><input value={numero} onChange={(e) => setNumero(e.target.value)} /><small>Pode deixar vazio e brincar depois</small></label>
              <label><span>Sexo</span>
                <select value={sexo} onChange={(e) => setSexo(e.target.value as 'M' | 'F' | '')}>
                  <option value="">—</option><option value="M">Macho</option><option value="F">Fêmea</option>
                </select>
              </label>
              <label><span>Peso ao nascer (kg)</span><input inputMode="decimal" value={peso} onChange={(e) => setPeso(e.target.value)} /></label>
            </div>
          </>
        )}
        {erro && <p className="erro">{erro}</p>}
        <div className="acoes"><button type="submit">Registrar {tipo.toLowerCase()}</button></div>
      </form>
    </section>
  )
}

export function RegistrarDesmame() {
  const animais = useColecao('animais')
  const eventos = useColecao('eventos')
  const [data, setData] = useState(hoje())
  const [pesos, setPesos] = useState<Record<string, string>>({})
  const [feitos, setFeitos] = useState<Set<string>>(new Set())
  const mAni = porId(animais)
  const bezerros = animais
    .filter((b) => b.status === 'Ativo' && (b.maeId || b.mae) && (feitos.has(b.id) || !desmamado(b, eventos)))
    .filter((b) => (idadeMeses(b.nascimento) ?? 0) >= 5 && (idadeMeses(b.nascimento) ?? 0) < 14)
    .sort((a, b) => (a.nascimento ?? '').localeCompare(b.nascimento ?? ''))

  const desmamar = (b: Animal) => {
    const kg = Number((pesos[b.id] ?? '').replace(',', '.'))
    const mae = b.maeId ? mAni.get(b.maeId) : animais.find((a) => a.numero === b.mae)
    salvar('eventos', { tipo: 'Desmame', femeaId: mae?.id ?? '', bezerroId: b.id, data, pesoKg: kg > 0 ? kg : undefined })
    if (kg > 0) salvar('pesagens', { animalId: b.id, data, pesoKg: kg, obs: 'Peso à desmama' })
    setFeitos((s) => new Set(s).add(b.id))
  }

  return (
    <section>
      <Migalha />
      <h1>🐮 Desmame</h1>
      <div className="cartao form grade"><label><span>Data do desmame</span><input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label></div>
      <p className="sutil">Bezerros de 5 a 14 meses ainda não desmamados (o ideal é por volta de {DESMAME_MESES} meses).</p>
      {bezerros.length === 0 ? <p className="vazio">Nenhum bezerro para desmamar.</p> : (
        <ul className="lista-diag">
          {bezerros.map((b) => (
            <li key={b.id}>
              <div>
                <strong>{rotuloAnimal(b)}</strong>
                <small className="sutil">{fmtIdade(b.nascimento)} · mãe {b.mae ?? '—'}</small>
              </div>
              {feitos.has(b.id) ? <span className="selo Ativo">✔ Desmamado</span> : (
                <div className="diag-botoes">
                  <input inputMode="decimal" placeholder="peso kg" value={pesos[b.id] ?? ''} onChange={(e) => setPesos({ ...pesos, [b.id]: e.target.value })} aria-label="Peso à desmama" />
                  <button className="peq" onClick={() => desmamar(b)}>Desmamar</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const DESC: Record<EventoRepro['tipo'], string> = {
  Cobertura: '❤️ Monta natural', IATF: '💉 IATF', Diagnóstico: '🩺 Diagnóstico', Parto: '🍼 Parto', Aborto: '💔 Aborto', Desmame: '🐮 Desmame', Anotação: '📝 Anotação',
}

/** Seção da ficha do animal: reprodução (fêmeas) e mãe/filhos. */
export function ReproAnimal({ a }: { a: Animal }) {
  const animais = useColecao('animais')
  const eventos = useColecao('eventos')
  const categorias = useColecao('categorias')
  const mAni = porId(animais)
  const mae = a.maeId ? mAni.get(a.maeId) : a.mae ? animais.find((x) => x.numero === a.mae) : undefined
  const filhos = bezerrosDe(a, animais).sort((x, y) => (y.nascimento ?? '').localeCompare(x.nascimento ?? ''))
  const meus = eventos.filter((e) => e.femeaId === a.id || e.bezerroId === a.id).sort((x, y) => y.data.localeCompare(x.data))
  const m = a.sexo === 'F' && a.tipo === 'Numerado' ? situacaoMatriz(a, eventos, animais, categorias) : undefined
  if (!m && !mae && !meus.length) return null

  return (
    <>
      <div className="titulo-linha">
        <h2>🐄 Reprodução</h2>
        {m && <Link to={`/reproducao/parto?femea=${a.id}`} className="botao peq">+ Parto</Link>}
      </div>
      <div className="cartao">
        <dl className="ficha">
          {m && <><dt>Situação</dt><dd><span className={`selo ${COR_SIT[m.situacao]}`}>{m.situacao}</span>{m.diasVazia !== undefined && ` há ${m.diasVazia} dias`}</dd></>}
          {m?.previsaoParto && <><dt>Previsão de parto</dt><dd>{fmtData(m.previsaoParto)} ({diasAte(m.previsaoParto)} dias)</dd></>}
          {m && <><dt>Partos</dt><dd>{m.partos}{m.intervaloPartosDias ? ` · intervalo médio ${m.intervaloPartosDias} dias` : ''}</dd></>}
          {mae && <><dt>Mãe</dt><dd><Link to={`/animais/${mae.id}`}>{rotuloAnimal(mae)}</Link></dd></>}
          {filhos.length > 0 && <><dt>Filhos</dt><dd>{filhos.map((f, i) => <span key={f.id}>{i > 0 && ', '}<Link to={`/animais/${f.id}`}>{rotuloAnimal(f)}</Link>{desmamado(f, eventos) ? '' : ' (ao pé)'}</span>)}</dd></>}
        </dl>
        {meus.length > 0 && (
          <ul className="linha-tempo">
            {meus.map((e) => (
              <li key={e.id}>
                <span className="sutil">{fmtData(e.data)}</span>{' '}
                <strong>{DESC[e.tipo]}</strong>
                {e.resultado && ` · ${e.resultado}`}{e.diasGestacao ? ` (${e.diasGestacao} d)` : ''}
                {e.touro && ` · touro ${e.touro}`}
                {e.bezerroId && e.bezerroId !== a.id && <> · <Link to={`/animais/${e.bezerroId}`}>{rotuloAnimal(mAni.get(e.bezerroId))}</Link></>}
                {e.pesoKg ? ` · ${fmtNum(e.pesoKg, 1)} kg` : ''}{e.natimorto ? ' · natimorto' : ''}
                <button className="perigo peq" style={{ marginLeft: '0.5rem' }} onClick={() => confirm('Excluir este registro?') && excluir('eventos', e.id)}>×</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
