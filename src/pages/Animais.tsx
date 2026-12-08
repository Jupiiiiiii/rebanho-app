import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Formulario, opcoesDe, opcoesFixas, type Campo } from '../components/Formulario'
import { excluir, salvar, useColecao } from '../data/store'
import type { Animal, Categoria } from '../data/types'
import { ReproAnimal } from './Reproducao'
import { UltimoManejo, useHistoricoTodos } from '../components/Historico'
import { Grade } from '../components/Grade'
import { ORDEM_FASES, useFases, type InfoFase } from '../data/fase'
import { fmtData, fmtIdade, fmtNum, gmd, hoje, idadeMeses, normalizar, porId, rotuloAnimal, somarDias } from '../util'
import { arvore, caminho, comDescendentes, nivel, opcoesLocais } from '../data/locais'

/** Categoria que o animal deveria ter pela idade e sexo (ou undefined). */
export function sugerirCategoria(a: Animal, categorias: Categoria[]) {
  const m = idadeMeses(a.nascimento)
  if (m === undefined || !a.sexo) return undefined
  const cand = categorias.filter(
    (c) =>
      (!c.especieId || !a.especieId || c.especieId === a.especieId) &&
      (!c.sexo || c.sexo === a.sexo) &&
      m >= (c.idadeMinMeses ?? 0) &&
      (c.idadeMaxMeses === undefined || m < c.idadeMaxMeses),
  )
  // Se o animal já está numa categoria válida (ex.: Touro x Boi), mantém.
  if (cand.some((c) => c.id === a.categoriaId)) return undefined
  return cand.sort((x, y) => (y.idadeMinMeses ?? 0) - (x.idadeMinMeses ?? 0))[0]
}

export function ListaAnimais() {
  const animais = useColecao('animais')
  const campos = useColecao('campos')
  const categorias = useColecao('categorias')
  const racas = useColecao('racas')
  const [busca, setBusca] = useState('')
  const [status, setStatus] = useState('Ativo')
  const [campoId, setCampoId] = useState('')
  const [categoriaId, setCategoriaId] = useState('')
  const [fase, setFase] = useState('')
  const [modo, setModo] = useState<'lista' | 'local' | 'idade' | 'grade'>(() => {
    try { return (localStorage.getItem('rebanho-modo-animais') as 'lista' | 'local' | 'idade' | 'grade') || 'lista' } catch { return 'lista' }
  })
  const fases = useFases()
  const trocarModo = (m: 'lista' | 'local' | 'idade' | 'grade') => {
    setModo(m)
    try { localStorage.setItem('rebanho-modo-animais', m) } catch { /* sem armazenamento */ }
  }

  const historico = useHistoricoTodos()
  const mCampo = porId(campos)
  const mCat = porId(categorias)
  const mRaca = porId(racas)

  const lista = useMemo(() => {
    const b = normalizar(busca)
    const dentro = campoId ? comDescendentes(campoId, campos) : null
    return animais
      .filter((a) => !status || a.status === status)
      .filter((a) => !dentro || dentro.has(a.campoId ?? ''))
      .filter((a) => !categoriaId || a.categoriaId === categoriaId)
      .filter((a) => !fase || (fases(a).fase ?? 'Sem idade') === fase)
      .filter((a) => !b || normalizar(`${a.numero ?? ''} ${a.nome ?? ''} ${a.obs ?? ''}`).includes(b))
      .sort((x, y) =>
        (x.numero ?? x.nome ?? '').localeCompare(y.numero ?? y.nome ?? '', 'pt-BR', { numeric: true }),
      )
  }, [animais, busca, status, campoId, categoriaId, campos, fase, fases])

  const linha = (a: Animal) => {
    const f: InfoFase = fases(a)
    const cad = mCat.get(a.categoriaId ?? '')?.nome
    return (
      <li key={a.id} className="com-historico">
        <Link to={`/animais/${a.id}`}>
          <strong>{rotuloAnimal(a)}</strong>
          <span>
            {[f.fase, cad && f.fase && !f.fase.startsWith(cad) && !cad.startsWith(f.fase) ? `cadastro: ${cad}` : !f.fase ? cad : '', mRaca.get(a.racaId ?? '')?.nome, a.sexo === 'M' ? 'Macho' : a.sexo === 'F' ? 'Fêmea' : '']
              .filter(Boolean)
              .join(' · ')}
          </span>
          <span className="sutil">
            {caminho(mCampo.get(a.campoId ?? ''), mCampo) || 'Sem local'}
            {a.nascimento ? ` · ${fmtIdade(a.nascimento)}` : ''}
            {f.peso !== undefined ? ` · ${fmtNum(f.peso)} kg` : ''}
            {f.falta ? ` · ${f.falta}` : ''}
          </span>
        </Link>
        <UltimoManejo a={a} itens={historico(a)} />
      </li>
    )
  }

  const cabecas = lista.reduce((s, a) => s + (a.tipo === 'Lote' ? a.quantidade ?? 0 : 1), 0)

  return (
    <section>
      <div className="titulo-linha">
        <h1>🐄 Animais</h1>
        <Link to="/animais/novo" className="botao">
          + Novo
        </Link>
      </div>
      <div className="abas">
        <button className={modo === 'lista' ? 'ativa' : ''} onClick={() => trocarModo('lista')}>Lista</button>
        <button className={modo === 'idade' ? 'ativa' : ''} onClick={() => trocarModo('idade')}>Por idade</button>
        <button className={modo === 'local' ? 'ativa' : ''} onClick={() => trocarModo('local')}>Por local · 12 meses</button>
        <button className={modo === 'grade' ? 'ativa' : ''} onClick={() => trocarModo('grade')}>Grade</button>
      </div>
      <div className="filtros">
        <input
          type="search"
          placeholder="Buscar por número ou nome…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          inputMode="search"
        />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Situação">
          <option value="">Todas as situações</option>
          {['Ativo', 'Vendido', 'Morto', 'Baixa'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select value={campoId} onChange={(e) => setCampoId(e.target.value)} aria-label="Local">
          <option value="">Todos os locais</option>
          {opcoesLocais(campos).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
        <select value={fase} onChange={(e) => setFase(e.target.value)} aria-label="Fase pela idade">
          <option value="">Todas as idades</option>
          {[...ORDEM_FASES, 'Sem idade'].map((f) => <option key={f}>{f}</option>)}
        </select>
        <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} aria-label="Categoria">
          <option value="">Todas as categorias</option>
          {opcoesDe(categorias).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
      </div>
      <p className="resumo">
        {lista.length} {lista.length === 1 ? 'registro' : 'registros'} · {cabecas} {cabecas === 1 ? 'cabeça' : 'cabeças'}
      </p>
      {lista.length === 0 ? (
        <p className="vazio">Nenhum animal encontrado.</p>
      ) : modo === 'local' ? (
        <PorLocal lista={lista} />
      ) : modo === 'grade' ? (
        <Grade lista={lista} />
      ) : (
        modo === 'idade' ? (
          <>
            {[...ORDEM_FASES, undefined].map((f) => {
              const doGrupo = lista.filter((a) => fases(a).fase === f)
              if (!doGrupo.length) return null
              return (
                <div key={f ?? 'sem'} className="grupo-local">
                  <h2>{f ? `${f}s`.replace('Boi para vendas', 'Bois para venda') : 'Sem data de nascimento nem categoria'} <small className="sutil">· {doGrupo.length}</small></h2>
                  <ul className="lista-animais">{doGrupo.map((a) => linha(a))}</ul>
                </div>
              )
            })}
          </>
        ) : (
        <ul className="lista-animais">{lista.map((a) => linha(a))}</ul>
        )
      )}
    </section>
  )
}

/** Animais agrupados por local, com o resumo de manejo e pesagem dos últimos 12 meses. */
function PorLocal({ lista }: { lista: Animal[] }) {
  const campos = useColecao('campos')
  const propriedades = useColecao('propriedades')
  const pesagens = useColecao('pesagens')
  const aplicacoes = useColecao('aplicacoes')
  const eventos = useColecao('eventos')
  const categorias = porId(useColecao('categorias'))
  const limite = somarDias(hoje(), -365)

  const grupos = useMemo(() => {
    const porLocal = new Map<string, Animal[]>()
    for (const a of lista) {
      const k = a.campoId && campos.some((c) => c.id === a.campoId) ? a.campoId : ''
      porLocal.set(k, [...(porLocal.get(k) ?? []), a])
    }
    const ordem = arvore(campos, propriedades)
    const out = ordem.filter((n) => porLocal.has(n.campo.id)).map((n) => ({ nome: n.caminho, nivel: nivel(n.campo), animais: porLocal.get(n.campo.id)! }))
    if (porLocal.has('')) out.push({ nome: 'Sem local definido', nivel: 'Outro' as const, animais: porLocal.get('')! })
    return out
  }, [lista, campos, propriedades])

  const resumo = (a: Animal) => {
    const pes = pesagens.filter((p) => p.animalId === a.id && p.data >= limite).sort((x, y) => x.data.localeCompare(y.data))
    const vac = aplicacoes.filter((v) => v.animalId === a.id && v.data >= limite)
    const ev = eventos.filter((e) => (e.femeaId === a.id || e.bezerroId === a.id) && e.data >= limite)
    const datas = [...pes.map((p) => p.data), ...vac.map((v) => v.data), ...ev.map((e) => e.data)].sort()
    return {
      ultimo: pes[pes.length - 1],
      ganho: pes.length >= 2 ? pes[pes.length - 1].pesoKg - pes[0].pesoKg : undefined,
      nPes: pes.length,
      nVac: vac.length,
      nEv: ev.length,
      ultimoManejo: datas[datas.length - 1],
    }
  }

  return (
    <>
      {grupos.map((g) => {
        const linhas = g.animais.map((a) => ({ a, r: resumo(a) }))
        const semManejo = linhas.filter((l) => !l.r.ultimoManejo).length
        return (
          <div key={g.nome} className="grupo-local">
            <h2>📍 {g.nome} <small className="sutil">· {g.animais.length} {g.animais.length === 1 ? 'animal' : 'animais'}{semManejo ? ` · ${semManejo} sem manejo em 12 meses` : ''}</small></h2>
            <div className="tabela-rolagem">
              <table>
                <thead><tr><th>Animal</th><th>Último peso</th><th>Ganho 12 m</th><th>Pesagens</th><th>Vacinas</th><th>Reprod.</th><th>Último manejo</th></tr></thead>
                <tbody>
                  {linhas.map(({ a, r }) => (
                    <tr key={a.id} className={r.ultimoManejo ? '' : 'apagado'}>
                      <td><Link to={`/animais/${a.id}`}>{rotuloAnimal(a)}</Link><br /><small className="sutil">{categorias.get(a.categoriaId ?? '')?.nome ?? ''}</small></td>
                      <td>{r.ultimo ? <>{fmtNum(r.ultimo.pesoKg, 1)} kg<br /><small className="sutil">{fmtData(r.ultimo.data)}</small></> : '—'}</td>
                      <td>{r.ganho !== undefined ? `${r.ganho >= 0 ? '+' : ''}${fmtNum(r.ganho, 1)} kg` : '—'}</td>
                      <td className="num">{r.nPes || '—'}</td>
                      <td className="num">{r.nVac || '—'}</td>
                      <td className="num">{r.nEv || '—'}</td>
                      <td>{r.ultimoManejo ? fmtData(r.ultimoManejo) : <span className="sutil">nenhum</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      })}
    </>
  )
}

export function FormAnimal() {
  const { id } = useParams()
  const nav = useNavigate()
  const animais = useColecao('animais')
  const especies = useColecao('especies')
  const racas = useColecao('racas')
  const categorias = useColecao('categorias')
  const propriedades = useColecao('propriedades')
  const campos = useColecao('campos')
  const existente = id ? animais.find((a) => a.id === id) : undefined
  if (id && !existente) return <p>Carregando…</p>

  const def: Partial<Animal> = existente ?? {
    tipo: 'Numerado',
    status: 'Ativo',
    especieId: especies.find((e) => e.nome === 'Bovino')?.id,
    propriedadeId: propriedades.length === 1 ? propriedades[0].id : undefined,
  }
  const numerado = (v: Record<string, unknown>) => v.tipo !== 'Lote'

  const camposForm: Campo[] = [
    { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', obrigatorio: true, opcoes: [
      { valor: 'Numerado', rotulo: 'Animal numerado (brinco)' },
      { valor: 'Lote', rotulo: 'Lote sem numeração' },
    ] },
    { nome: 'numero', rotulo: 'Número / brinco', mostrarSe: numerado },
    { nome: 'nome', rotulo: 'Nome', dica: 'Opcional para numerados' },
    { nome: 'quantidade', rotulo: 'Quantidade de cabeças', tipo: 'numero', obrigatorio: true, mostrarSe: (v) => !numerado(v) },
    { nome: 'especieId', rotulo: 'Espécie', tipo: 'select', opcoes: opcoesDe(especies) },
    { nome: 'racaId', rotulo: 'Raça', tipo: 'select', opcoes: opcoesDe(racas) },
    { nome: 'sexo', rotulo: 'Sexo', tipo: 'select', opcoes: [{ valor: 'M', rotulo: 'Macho' }, { valor: 'F', rotulo: 'Fêmea' }] },
    { nome: 'categoriaId', rotulo: 'Categoria', tipo: 'select', opcoes: opcoesDe(categorias) },
    { nome: 'nascimento', rotulo: 'Nascimento', tipo: 'data' },
    { nome: 'propriedadeId', rotulo: 'Propriedade', tipo: 'select', opcoes: opcoesDe(propriedades) },
    { nome: 'campoId', rotulo: 'Local (criadouro / piquete)', tipo: 'select', opcoes: opcoesLocais(campos) },
    { nome: 'mae', rotulo: 'Mãe (número)', mostrarSe: numerado },
    { nome: 'pai', rotulo: 'Pai (número)', mostrarSe: numerado },
    { nome: 'status', rotulo: 'Situação', tipo: 'select', obrigatorio: true, opcoes: opcoesFixas('Ativo', 'Vendido', 'Morto', 'Baixa') },
    { nome: 'obs', rotulo: 'Observações', tipo: 'area' },
  ]

  return (
    <section>
      <p className="migalha">
        <Link to="/animais">Animais</Link> ›
      </p>
      <h1>{existente ? `Editar ${rotuloAnimal(existente)}` : 'Novo animal'}</h1>
      <div className="cartao">
        <Formulario
          campos={camposForm}
          inicial={def as Record<string, unknown>}
          aoCancelar={() => nav(-1)}
          aoSalvar={(v) => {
            if (v.tipo === 'Numerado' && v.numero) {
              const dup = animais.find((a) => a.numero === v.numero && a.id !== v.id && a.status === 'Ativo')
              if (dup && !confirm(`Já existe um animal ativo com o número ${String(v.numero)}. Salvar mesmo assim?`)) return
            }
            if (v.tipo === 'Lote') {
              delete v.numero
              delete v.mae
              delete v.pai
            }
            const novo = salvar('animais', v as never)
            nav(`/animais/${novo}`, { replace: true })
          }}
        />
      </div>
    </section>
  )
}

export function DetalheAnimal() {
  const { id } = useParams()
  const animais = useColecao('animais')
  const a = animais.find((x) => x.id === id)
  if (!a) return <p>Animal não encontrado (talvez ainda esteja carregando).</p>
  return <FichaAnimal a={a} />
}

/** Ficha completa do animal (usada na página do animal e na busca do Início). */
export function FichaAnimal({ a, naInicio = false }: { a: Animal; naInicio?: boolean }) {
  const nav = useNavigate()
  const pesagens = useColecao('pesagens')
  const aplicacoes = useColecao('aplicacoes')
  const vacinas = useColecao('vacinas')
  const categorias = useColecao('categorias')
  const racas = useColecao('racas')
  const especies = useColecao('especies')
  const campos = useColecao('campos')
  const propriedades = useColecao('propriedades')
  const fase = useFases()(a)
  const pes = pesagens.filter((p) => p.animalId === a.id).sort((x, y) => y.data.localeCompare(x.data))
  const apl = aplicacoes.filter((p) => p.animalId === a.id).sort((x, y) => y.data.localeCompare(x.data))
  const mVac = porId(vacinas)
  const ganho = gmd(pes)
  const sugestao = sugerirCategoria(a, categorias)
  const nome = <T extends { id: string; nome: string }>(lista: T[], id?: string) => lista.find((i) => i.id === id)?.nome ?? '—'

  return (
    <section className={naInicio ? 'ficha-inicio' : ''}>
      {!naInicio && (
        <p className="migalha">
          <Link to="/animais">Animais</Link> ›
        </p>
      )}
      <div className="titulo-linha">
        {naInicio ? <h2>{rotuloAnimal(a)}</h2> : <h1>{rotuloAnimal(a)}</h1>}
        <Link to={`/animais/${a.id}/editar`} className="botao sec">
          Editar
        </Link>
      </div>

      {sugestao && (
        <div className="alerta">
          Pela idade, este animal deveria ser <strong>{sugestao.nome}</strong>.{' '}
          <button className="peq" onClick={() => salvar('animais', { ...a, categoriaId: sugestao.id })}>
            Atualizar categoria
          </button>
        </div>
      )}

      <div className="cartao">
        <dl className="ficha">
          <dt>Situação</dt>
          <dd><span className={`selo ${a.status}`}>{a.status}</span></dd>
          {a.tipo === 'Lote' && (<><dt>Cabeças</dt><dd>{a.quantidade}</dd></>)}
          <dt>Espécie</dt><dd>{nome(especies, a.especieId)}</dd>
          <dt>Raça</dt><dd>{nome(racas, a.racaId)}</dd>
          <dt>Categoria</dt><dd>{nome(categorias, a.categoriaId)}{fase.fase && fase.automatica ? ` · pela idade: ${fase.fase}${fase.falta ? ` (${fase.falta})` : ''}` : ''}</dd>
          <dt>Sexo</dt><dd>{a.sexo === 'M' ? 'Macho' : a.sexo === 'F' ? 'Fêmea' : '—'}</dd>
          <dt>Nascimento</dt><dd>{fmtData(a.nascimento)} {a.nascimento && `(${fmtIdade(a.nascimento)})`}</dd>
          <dt>Propriedade</dt><dd>{nome(propriedades, a.propriedadeId)}</dd>
          <dt>Local</dt><dd>{caminho(campos.find((c) => c.id === a.campoId), porId(campos)) || '—'}</dd>
          {a.tipo === 'Numerado' && (<><dt>Mãe / Pai</dt><dd>{a.mae || '—'} / {a.pai || '—'}</dd></>)}
          {a.obs && (<><dt>Obs.</dt><dd>{a.obs}</dd></>)}
        </dl>
      </div>

      <ReproAnimal a={a} />

      <div className="titulo-linha">
        <h2>⚖️ Pesagens</h2>
        <Link to={`/manejo/pesagem?animal=${a.id}`} className="botao peq">+ Pesagem</Link>
      </div>
      {pes.length > 0 && (
        <p className="resumo">
          Último peso: <strong>{fmtNum(pes[0].pesoKg, 1)} kg</strong>
          {ganho !== undefined && <> · Ganho médio: <strong>{fmtNum(ganho * 1000, 0)} g/dia</strong></>}
        </p>
      )}
      {pes.length === 0 ? <p className="vazio">Nenhuma pesagem.</p> : (
        <div className="tabela-rolagem">
          <table>
            <thead><tr><th>Data</th><th>Peso (kg)</th><th>Variação</th><th /></tr></thead>
            <tbody>
              {pes.map((p, i) => {
                const ant = pes[i + 1]
                return (
                  <tr key={p.id}>
                    <td>{fmtData(p.data)}</td>
                    <td>{fmtNum(p.pesoKg, 1)}</td>
                    <td>{ant ? `${p.pesoKg - ant.pesoKg >= 0 ? '+' : ''}${fmtNum(p.pesoKg - ant.pesoKg, 1)}` : '—'}</td>
                    <td className="acoes-linha">
                      <button className="perigo peq" onClick={() => confirm('Excluir esta pesagem?') && excluir('pesagens', p.id)}>Excluir</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="titulo-linha">
        <h2>💉 Vacinas e medicamentos</h2>
        <Link to={`/manejo/vacinacao?animal=${a.id}`} className="botao peq">+ Vacina</Link>
      </div>
      {apl.length === 0 ? <p className="vazio">Nenhuma aplicação.</p> : (
        <div className="tabela-rolagem">
          <table>
            <thead><tr><th>Data</th><th>Vacina</th><th>Dose</th><th>Próxima</th><th /></tr></thead>
            <tbody>
              {apl.map((p) => (
                <tr key={p.id}>
                  <td>{fmtData(p.data)}</td>
                  <td>{mVac.get(p.vacinaId)?.nome ?? '—'}</td>
                  <td>{p.dose ?? '—'}</td>
                  <td>{fmtData(p.proximaDose)}</td>
                  <td className="acoes-linha">
                    <button className="perigo peq" onClick={() => confirm('Excluir esta aplicação?') && excluir('aplicacoes', p.id)}>Excluir</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!naInicio && <p style={{ marginTop: '2rem' }}>
        <button
          className="perigo"
          onClick={() => {
            if (confirm('Excluir este animal? (Para venda ou morte, prefira mudar a situação.)')) {
              excluir('animais', a.id)
              nav('/animais')
            }
          }}
        >
          Excluir animal
        </button>
      </p>}
    </section>
  )
}
