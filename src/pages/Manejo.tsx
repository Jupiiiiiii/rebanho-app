import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { opcoesDe } from '../components/Formulario'
import { CartaoHistorico } from '../components/Historico'
import { comDescendentes, opcoesLocais } from '../data/locais'
import { salvar, useColecao } from '../data/store'
import type { Animal } from '../data/types'
import { fmtNum, hoje, porId, rotuloAnimal, somarDias } from '../util'

export function MenuManejo() {
  return (
    <section>
      <h1>Manejo</h1>
      <div className="menu-grade">
        <Link to="/manejo/consulta" className="cartao-link"><span className="icone">🔎</span>Consultar brinco (histórico)</Link>
        <Link to="/manejo/pesagem" className="cartao-link"><span className="icone">⚖️</span>Pesagem rápida</Link>
        <Link to="/manejo/vacinacao" className="cartao-link"><span className="icone">💉</span>Vacinação (individual ou em lote)</Link>
        <Link to="/animais" className="cartao-link"><span className="icone">🐄</span>Animais</Link>
        <Link to="/agenda" className="cartao-link"><span className="icone">📅</span>Próximas vacinas</Link>
        <Link to="/reproducao" className="cartao-link"><span className="icone">🍼</span>Reprodução</Link>
        <Link to="/cadastros" className="cartao-link"><span className="icone">📋</span>Cadastros</Link>
      </div>
    </section>
  )
}

function acharAnimal(animais: Animal[], texto: string) {
  const t = texto.trim().toLowerCase()
  if (!t) return undefined
  const ativos = animais.filter((a) => a.status === 'Ativo')
  return (
    ativos.find((a) => (a.numero ?? '').toLowerCase() === t) ??
    ativos.find((a) => (a.nome ?? '').toLowerCase() === t)
  )
}

interface Feito {
  id: string
  rotulo: string
  peso: number
  anterior?: number
}

export function PesagemRapida() {
  const [params] = useSearchParams()
  const animais = useColecao('animais')
  const pesagens = useColecao('pesagens')
  const inicial = animais.find((a) => a.id === params.get('animal'))
  const [data, setData] = useState(hoje())
  const [ident, setIdent] = useState(inicial ? inicial.numero ?? inicial.nome ?? '' : '')
  const [loteId, setLoteId] = useState(inicial?.tipo === 'Lote' ? inicial.id : '')
  const [peso, setPeso] = useState('')
  const [feitos, setFeitos] = useState<Feito[]>([])
  const [erro, setErro] = useState('')
  const refIdent = useRef<HTMLInputElement>(null)
  const refPeso = useRef<HTMLInputElement>(null)

  const lotes = animais.filter((a) => a.tipo === 'Lote' && a.status === 'Ativo')
  const alvo = loteId ? animais.find((a) => a.id === loteId) : acharAnimal(animais, ident)

  const ultimo = (animalId: string) =>
    pesagens.filter((p) => p.animalId === animalId).sort((a, b) => b.data.localeCompare(a.data))[0]?.pesoKg

  const registrar = (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    const kg = Number(peso.replace(',', '.'))
    if (!kg || kg <= 0) return setErro('Informe um peso válido.')
    let animal = alvo
    if (!animal) {
      if (!ident.trim()) return setErro('Informe o número do animal.')
      if (!confirm(`Animal "${ident}" não existe. Cadastrar agora com este número?`)) return
      const id = salvar('animais', { tipo: 'Numerado', numero: ident.trim(), status: 'Ativo' })
      animal = { id, tipo: 'Numerado', numero: ident.trim(), status: 'Ativo', atualizadoEm: '' }
    }
    const anterior = ultimo(animal.id)
    const id = salvar('pesagens', { animalId: animal.id, data, pesoKg: kg })
    setFeitos((f) => [{ id, rotulo: rotuloAnimal(animal), peso: kg, anterior }, ...f])
    setPeso('')
    if (!loteId) {
      setIdent('')
      refIdent.current?.focus()
    } else refPeso.current?.focus()
  }

  return (
    <section>
      <p className="migalha"><Link to="/manejo">Manejo</Link> ›</p>
      <h1>⚖️ Pesagem rápida</h1>
      <p className="sutil">Digite o número, o peso e aperte Enter. Funciona sem internet.</p>
      <form className="cartao form" onSubmit={registrar}>
        <div className="grade">
          <label><span>Data</span><input type="date" value={data} onChange={(e) => setData(e.target.value)} required /></label>
          {lotes.length > 0 && (
            <label>
              <span>Ou escolha um lote</span>
              <select value={loteId} onChange={(e) => setLoteId(e.target.value)}>
                <option value="">— animal numerado —</option>
                {lotes.map((l) => <option key={l.id} value={l.id}>{rotuloAnimal(l)}</option>)}
              </select>
            </label>
          )}
          {!loteId && (
            <label>
              <span>Número / brinco</span>
              <input ref={refIdent} value={ident} onChange={(e) => setIdent(e.target.value)} autoFocus inputMode="text" autoComplete="off"
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); refPeso.current?.focus() } }} />
              <small>{ident && (alvo ? `✔ ${rotuloAnimal(alvo)}` : 'Não encontrado: será cadastrado')}</small>
            </label>
          )}
          <label>
            <span>Peso (kg){loteId ? ' médio' : ''}</span>
            <input ref={refPeso} value={peso} onChange={(e) => setPeso(e.target.value)} inputMode="decimal" autoComplete="off" />
            {alvo && ultimo(alvo.id) !== undefined && <small>Último: {fmtNum(ultimo(alvo.id), 1)} kg</small>}
          </label>
        </div>
        {erro && <p className="erro">{erro}</p>}
        <div className="acoes"><button type="submit">Registrar pesagem</button></div>
      </form>

      {alvo && <CartaoHistorico a={alvo} />}

      {feitos.length > 0 && (
        <>
          <h2>Registrados agora ({feitos.length})</h2>
          <ul className="lista-simples">
            {feitos.map((f) => (
              <li key={f.id}>
                <strong>{f.rotulo}</strong>: {fmtNum(f.peso, 1)} kg
                {f.anterior !== undefined && (
                  <span className="sutil"> ({f.peso - f.anterior >= 0 ? '+' : ''}{fmtNum(f.peso - f.anterior, 1)} kg)</span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

export function Vacinacao() {
  const [params] = useSearchParams()
  const animais = useColecao('animais')
  const vacinas = useColecao('vacinas')
  const campos = useColecao('campos')
  const [vacinaId, setVacinaId] = useState('')
  const [data, setData] = useState(hoje())
  const [dose, setDose] = useState('')
  const [loteVacina, setLoteVacina] = useState('')
  const [responsavel, setResponsavel] = useState('')
  const [proxima, setProxima] = useState('')
  const [campoId, setCampoId] = useState('')
  const [busca, setBusca] = useState('')
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set(params.get('animal') ? [params.get('animal')!] : []))
  const [ok, setOk] = useState('')

  const vacina = vacinas.find((v) => v.id === vacinaId)
  const proximaCalc = vacina?.reforcoDias ? somarDias(data, vacina.reforcoDias) : ''
  const mCampo = porId(campos)

  const visiveis = useMemo(
    () =>
      animais
        .filter((a) => a.status === 'Ativo')
        .filter((a) => !campoId || comDescendentes(campoId, campos).has(a.campoId ?? ''))
        .filter((a) => !busca || `${a.numero ?? ''} ${a.nome ?? ''}`.toLowerCase().includes(busca.toLowerCase()))
        .sort((x, y) => (x.numero ?? x.nome ?? '').localeCompare(y.numero ?? y.nome ?? '', 'pt-BR', { numeric: true })),
    [animais, campoId, busca],
  )

  const alternar = (id: string) =>
    setMarcados((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const todosVisiveis = visiveis.length > 0 && visiveis.every((a) => marcados.has(a.id))

  const aplicar = (e: FormEvent) => {
    e.preventDefault()
    if (!vacinaId || marcados.size === 0) return
    for (const animalId of marcados) {
      salvar('aplicacoes', {
        animalId,
        vacinaId,
        data,
        dose: dose || (vacina?.doseMl ? `${vacina.doseMl} ml` : undefined),
        loteVacina,
        responsavel,
        proximaDose: proxima || proximaCalc || undefined,
      })
    }
    setOk(`${vacina?.nome} registrada em ${marcados.size} ${marcados.size === 1 ? 'registro' : 'registros'}.`)
    setMarcados(new Set())
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const cabecas = animais.filter((a) => marcados.has(a.id)).reduce((s, a) => s + (a.tipo === 'Lote' ? a.quantidade ?? 0 : 1), 0)

  return (
    <section>
      <p className="migalha"><Link to="/manejo">Manejo</Link> ›</p>
      <h1>💉 Vacinação</h1>
      {ok && <p className="sucesso">✔ {ok}</p>}
      <form className="form" onSubmit={aplicar}>
        <div className="cartao">
          <div className="grade">
            <label>
              <span>Vacina / medicamento *</span>
              <select value={vacinaId} onChange={(e) => setVacinaId(e.target.value)} required>
                <option value="">—</option>
                {opcoesDe(vacinas).map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
              </select>
              {vacinas.length === 0 && <small>Cadastre vacinas em <Link to="/cadastros/vacinas">Cadastros</Link>.</small>}
            </label>
            <label><span>Data *</span><input type="date" value={data} onChange={(e) => setData(e.target.value)} required /></label>
            <label><span>Dose</span><input value={dose} onChange={(e) => setDose(e.target.value)} placeholder={vacina?.doseMl ? `${vacina.doseMl} ml` : ''} /></label>
            <label><span>Lote da vacina</span><input value={loteVacina} onChange={(e) => setLoteVacina(e.target.value)} /></label>
            <label><span>Responsável</span><input value={responsavel} onChange={(e) => setResponsavel(e.target.value)} /></label>
            <label>
              <span>Próxima dose</span>
              <input type="date" value={proxima || proximaCalc} onChange={(e) => setProxima(e.target.value)} />
              {vacina?.reforcoDias && <small>Calculada: reforço a cada {vacina.reforcoDias} dias</small>}
            </label>
          </div>
        </div>

        <h2>Quais animais?</h2>
        <div className="filtros">
          <select value={campoId} onChange={(e) => setCampoId(e.target.value)} aria-label="Campo">
            <option value="">Todos os campos</option>
            {opcoesLocais(campos).map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
          </select>
          <input type="search" placeholder="Filtrar por número…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <button type="button" className="sec" onClick={() =>
            setMarcados((s) => {
              const n = new Set(s)
              visiveis.forEach((a) => (todosVisiveis ? n.delete(a.id) : n.add(a.id)))
              return n
            })}>
            {todosVisiveis ? 'Desmarcar' : 'Marcar'} todos ({visiveis.length})
          </button>
        </div>
        {busca && visiveis.length === 1 && <CartaoHistorico a={visiveis[0]} limite={5} />}
        <ul className="lista-marcar">
          {visiveis.map((a) => (
            <li key={a.id}>
              <label>
                <input type="checkbox" checked={marcados.has(a.id)} onChange={() => alternar(a.id)} />
                <span>{rotuloAnimal(a)}</span>
                <span className="sutil">{mCampo.get(a.campoId ?? '')?.nome ?? ''}</span>
              </label>
            </li>
          ))}
        </ul>
        <div className="barra-fixa">
          <span>{marcados.size} selecionados · {cabecas} cab.</span>
          <button type="submit" disabled={!vacinaId || marcados.size === 0}>Registrar vacinação</button>
        </div>
      </form>
    </section>
  )
}

export function ConsultaBrinco() {
  const animais = useColecao('animais')
  const [texto, setTexto] = useState('')
  const t = texto.trim().toLowerCase()
  const achados = t
    ? animais.filter((a) => (a.numero ?? '').toLowerCase() === t || (a.nome ?? '').toLowerCase() === t)
    : []
  const parecidos = t && !achados.length
    ? animais.filter((a) => (a.numero ?? '').toLowerCase().startsWith(t)).slice(0, 8)
    : []
  return (
    <section>
      <p className="migalha"><Link to="/manejo">Manejo</Link> ›</p>
      <h1>🔎 Consultar brinco</h1>
      <div className="cartao form">
        <label><span>Número / brinco</span>
          <input value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus autoComplete="off" inputMode="text" />
        </label>
      </div>
      {achados.map((a) => <CartaoHistorico key={a.id} a={a} limite={50} />)}
      {parecidos.length > 0 && (
        <p>Você quis dizer: {parecidos.map((a, i) => (
          <span key={a.id}>{i > 0 && ', '}<button className="sec peq" onClick={() => setTexto(a.numero ?? '')}>{a.numero}</button></span>
        ))}</p>
      )}
      {t && !achados.length && !parecidos.length && <p className="vazio">Nenhum animal com esse número.</p>}
    </section>
  )
}
