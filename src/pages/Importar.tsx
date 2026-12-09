// Importação das planilhas antigas (arquivo .json gerado a partir dos .xls).
// Mostra uma prévia do que vai entrar e só grava depois do "Importar".
// Pode ser repetida: o que já existe (mesmo brinco no mesmo criadouro, mesmo
// evento na mesma data, mesma pesagem na mesma data) não é duplicado.
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { lerColecao, novoId, salvar, useColecao } from '../data/store'
import type { Animal, EventoRepro, Pesagem, StatusAnimal, TipoEventoRepro } from '../data/types'
import { fmtNum } from '../util'

interface ArqAnimal {
  chave: string
  numero: string
  local: string
  sexo?: 'M' | 'F'
  categoria?: string
  nascimento?: string
  mae?: string
  maeChave?: string
  status?: StatusAnimal
  obs?: string
}
interface ArqImportacao {
  formato: 'rebanho-importacao'
  titulo: string
  locais: { nome: string; tipo: 'Criadouro' }[]
  categorias: string[]
  animais: ArqAnimal[]
  atualizar?: { chave: string; status?: StatusAnimal; obs?: string }[]
  eventos: { animal: string; tipo: TipoEventoRepro; data: string; resultado?: 'Prenha' | 'Vazia'; diasGestacao?: number; bezerroChave?: string; pesoKg?: number; obs?: string }[]
  pesagens: { animal: string; data: string; pesoKg: number; obs?: string }[]
}

type Gravacao = { col: 'campos' | 'categorias' | 'animais' | 'eventos' | 'pesagens'; dados: Record<string, unknown> }

interface Plano {
  titulo: string
  gravar: Gravacao[]
  novos: { locais: number; categorias: number; animais: number; vendidos: number; eventos: Record<string, number>; pesagens: number; atualizados: number }
  jaExistiam: { animais: number; eventos: number; pesagens: number }
  avisos: string[]
}

const norm = (s?: string) => (s ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
const nucleo = (n?: string) => norm(n).split(/\s+/)[0]

function planejar(arq: ArqImportacao): Plano {
  const campos = [...lerColecao('campos')]
  const cats = [...lerColecao('categorias')]
  const props = lerColecao('propriedades')
  const especies = lerColecao('especies')
  const animais = lerColecao('animais')
  const eventos = lerColecao('eventos')
  const pesagens = lerColecao('pesagens')
  const gravar: Gravacao[] = []
  const avisos: string[] = []
  const novos = { locais: 0, categorias: 0, animais: 0, vendidos: 0, eventos: {} as Record<string, number>, pesagens: 0, atualizados: 0 }
  const jaExistiam = { animais: 0, eventos: 0, pesagens: 0 }

  // Criadouros
  const localId: Record<string, string> = {}
  for (const l of arq.locais) {
    let c = campos.find((x) => norm(x.nome) === norm(l.nome))
    if (!c) {
      const id = novoId()
      c = { id, nome: l.nome, tipo: 'Criadouro', propriedadeId: props[0]?.id, atualizadoEm: '' }
      campos.push(c)
      gravar.push({ col: 'campos', dados: { id, nome: l.nome, tipo: 'Criadouro', propriedadeId: props[0]?.id } })
      novos.locais++
    }
    localId[l.nome] = c.id
  }
  // Categorias
  const bovino = especies.find((e) => norm(e.nome) === 'bovino')?.id
  const catId: Record<string, string> = {}
  for (const nome of arq.categorias) {
    let c = cats.find((x) => norm(x.nome) === norm(nome))
    if (!c) {
      const id = novoId()
      c = { id, nome, especieId: bovino, atualizadoEm: '' }
      cats.push(c)
      gravar.push({ col: 'categorias', dados: { id, nome, especieId: bovino } })
      novos.categorias++
    }
    catId[nome] = c.id
  }

  // Animais: a "chave" do arquivo é "<criadouro>:<nº do brinco>".
  const LOCAL_DA_CHAVE: Record<string, string> = { P: 'Paiolão', XV: 'XV' }
  const existente = (chave: string): Animal | undefined => {
    const [loc, num] = chave.split(':')
    const cid = localId[LOCAL_DA_CHAVE[loc] ?? loc]
    return animais.find((a) => a.tipo === 'Numerado' && a.campoId === cid && nucleo(a.numero) === norm(num))
  }
  const idDa: Record<string, string> = {}
  const resolver = (chave?: string) => (chave ? idDa[chave] ?? existente(chave)?.id : undefined)
  const novosAnimais: Record<string, Record<string, unknown>> = {}
  for (const a of arq.animais) {
    const ja = existente(a.chave)
    if (ja) {
      idDa[a.chave] = ja.id
      jaExistiam.animais++
      continue
    }
    const id = novoId()
    idDa[a.chave] = id
    const campo = campos.find((c) => c.id === localId[a.local])
    const dados: Record<string, unknown> = {
      id, tipo: 'Numerado', numero: a.numero, sexo: a.sexo, categoriaId: a.categoria ? catId[a.categoria] : undefined,
      especieId: bovino, nascimento: a.nascimento ?? (a.categoria && /vaca|novilha/i.test(a.categoria) ? nascimentoPeloBrinco(a.numero).data : undefined), campoId: localId[a.local], propriedadeId: campo?.propriedadeId,
      mae: a.mae, status: a.status ?? 'Ativo', obs: a.obs,
    }
    novosAnimais[a.chave] = dados
    gravar.push({ col: 'animais', dados })
    novos.animais++
    if (a.status === 'Vendido') novos.vendidos++
  }
  // Vínculo com a mãe (depois de todos terem id)
  for (const a of arq.animais) {
    const d = novosAnimais[a.chave]
    if (d && a.maeChave) {
      const m = resolver(a.maeChave)
      if (m) d.maeId = m
    }
  }
  // Animais já cadastrados que mudaram (vendas)
  for (const u of arq.atualizar ?? []) {
    const id = resolver(u.chave)
    if (!id) {
      avisos.push(`Para marcar como vendido: ${u.chave.replace(':', ' ')} não foi achado. Importe as partes 1 e 2 antes da 3.`)
      continue
    }
    const novo = novosAnimais[u.chave]
    const atual = novo ?? animais.find((x) => x.id === id)
    if (!atual) continue
    const obs = String(atual.obs ?? '')
    const linha = u.obs && !obs.includes(u.obs) ? u.obs : ''
    if (atual.status === u.status && !linha) continue
    const dados = { ...(novo ?? atual), status: u.status ?? atual.status, obs: [obs, linha].filter(Boolean).join('\n') }
    if (novo) Object.assign(novo, dados)
    else gravar.push({ col: 'animais', dados })
    novos.atualizados++
  }
  // Eventos de reprodução
  const evExiste = (f: string, tipo: string, data: string, b?: string) =>
    eventos.some((e: EventoRepro) => e.femeaId === f && e.tipo === tipo && e.data === data && (e.bezerroId ?? '') === (b ?? ''))
  let semAnimal = 0
  for (const e of arq.eventos) {
    const f = e.animal ? resolver(e.animal) : ''
    const b = resolver(e.bezerroChave)
    if (f === undefined || (e.bezerroChave && !b)) { semAnimal++; continue }
    if (evExiste(f, e.tipo, e.data, b)) { jaExistiam.eventos++; continue }
    gravar.push({ col: 'eventos', dados: { tipo: e.tipo, femeaId: f, data: e.data, resultado: e.resultado, diasGestacao: e.diasGestacao, bezerroId: b, pesoKg: e.pesoKg, obs: e.obs } })
    novos.eventos[e.tipo] = (novos.eventos[e.tipo] ?? 0) + 1
  }
  // Pesagens
  for (const p of arq.pesagens) {
    const id = resolver(p.animal)
    if (!id) { semAnimal++; continue }
    if (pesagens.some((x: Pesagem) => x.animalId === id && x.data === p.data)) { jaExistiam.pesagens++; continue }
    gravar.push({ col: 'pesagens', dados: { animalId: id, data: p.data, pesoKg: p.pesoKg, obs: p.obs } })
    novos.pesagens++
  }
  if (semAnimal) avisos.push(`${semAnimal} eventos ou pesagens são de animais que não estão no app; importe as partes anteriores primeiro.`)
  return { titulo: arq.titulo, gravar, novos, jaExistiam, avisos }
}

export const NASCIMENTO_RESERVA = '2019-06-30'

/** Regra da fazenda: vaca/novilha nasceu no ano do começo do brinco (2204 → 30/06/2022).
 *  Brinco curto (28, 706…) é de 2019: fica com 30/06/2019 (confirmado pela Jupi). */
export function nascimentoPeloBrinco(numero?: string): { data: string; peloBrinco: boolean } {
  const m = (numero ?? '').toUpperCase().match(/^[A-Z]*\s*(\d{2})\d{2,}/)
  const anoAtual = new Date().getFullYear() % 100
  if (m) {
    const yy = Number(m[1])
    if (yy >= 10 && yy <= anoAtual) return { data: `20${m[1]}-06-30`, peloBrinco: true }
  }
  return { data: NASCIMENTO_RESERVA, peloBrinco: false }
}

/** Vacas e novilhas sem nascimento, ou com o padrão antigo 30/06/2019 que o brinco corrige. */
function femeasParaPadronizar() {
  const cats = lerColecao('categorias')
  const alvo = new Set(cats.filter((c) => /vaca|novilha/i.test(c.nome)).map((c) => c.id))
  return lerColecao('animais')
    .filter((a) => a.tipo === 'Numerado' && alvo.has(a.categoriaId ?? ''))
    .map((a) => ({ a, n: nascimentoPeloBrinco(a.numero) }))
    .filter(({ a, n }) => !a.nascimento || (a.nascimento === NASCIMENTO_RESERVA && n.data !== NASCIMENTO_RESERVA))
}

export function Importar() {
  const animaisAgora = useColecao('animais')
  const semNasc = useMemo(() => femeasParaPadronizar(), [animaisAgora]) // eslint-disable-line react-hooks/exhaustive-deps
  const reserva = semNasc.filter((x) => !x.n.peloBrinco).length
  const padronizar = () => {
    for (const { a, n } of semNasc) salvar('animais', { ...a, nascimento: n.data })
    setFeito(`${semNasc.length} vacas e novilhas com nascimento em 30/06 do ano do brinco${reserva ? ` (${reserva} de brinco curto, de 2019)` : ''}.`)
  }
  const [plano, setPlano] = useState<Plano>()
  const [erro, setErro] = useState('')
  const [feito, setFeito] = useState('')

  const abrir = async (f?: File) => {
    setErro(''); setFeito(''); setPlano(undefined)
    if (!f) return
    try {
      const arq = JSON.parse(await f.text()) as ArqImportacao
      if (arq.formato !== 'rebanho-importacao') throw new Error('este arquivo não é uma importação de planilhas')
      setPlano(planejar(arq))
    } catch (e) {
      setErro('Não consegui ler o arquivo: ' + (e instanceof Error ? e.message : String(e)))
    }
  }

  const importar = () => {
    if (!plano) return
    for (const g of plano.gravar) salvar(g.col, g.dados as never)
    setFeito(`${fmtNum(plano.gravar.length)} registros gravados neste aparelho. Eles vão para a nuvem sozinhos; deixe o app aberto com internet até aparecer "Sincronizado".`)
    setPlano(undefined)
  }

  const n = plano?.novos
  return (
    <section>
      <h1>📥 Importar planilhas</h1>
      <div className="cartao">
        <p>Escolha um dos arquivos <strong>parte1</strong>, <strong>parte2</strong> ou <strong>parte3</strong>, nessa ordem. Antes de gravar, o app mostra o que vai entrar.</p>
        <p className="sutil"><small>Pode importar de novo sem medo: o que já existe não é duplicado.</small></p>
        <label className="botao">
          Escolher arquivo
          <input type="file" accept="application/json,.json" hidden onChange={(e) => { void abrir(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {erro && <p className="erro">{erro}</p>}
        {feito && <p className="sucesso">✅ {feito}</p>}
      </div>
      {semNasc.length > 0 && (
        <div className="cartao">
          <h2>Vacas e novilhas sem data de nascimento</h2>
          <p>{semNasc.length} estão sem data de nascimento. Pela regra da fazenda, elas nasceram no <strong>ano do começo do brinco</strong>: 2204 fica 30/06/2022, e 25107 fica 30/06/2025.
            {reserva > 0 && <> Brinco curto (ex.: 28, 706) é de 2019: {reserva} ficam com 30/06/2019.</>}</p>
          <button onClick={padronizar}>Padronizar {semNasc.length} pelo brinco</button>
        </div>
      )}
      {plano && n && (
        <div className="cartao">
          <h2>{plano.titulo}</h2>
          <ul className="lista-simples">
            {n.locais > 0 && <li>🏡 {n.locais} criadouro(s) novo(s)</li>}
            {n.categorias > 0 && <li>🏷️ {n.categorias} categoria(s) nova(s)</li>}
            <li>🐄 <strong>{n.animais}</strong> animais novos{n.vendidos ? ` (${n.vendidos} já vendidos)` : ''}</li>
            {n.atualizados > 0 && <li>💰 {n.atualizados} animais marcados como vendidos</li>}
            {Object.entries(n.eventos).map(([t, q]) => <li key={t}>❤️ {q} {t === 'IATF' ? 'inseminações (IATF)' : t === 'Diagnóstico' ? 'diagnósticos de prenhez' : t === 'Parto' ? 'partos' : t.toLowerCase() + 's'}</li>)}
            {n.pesagens > 0 && <li>⚖️ {n.pesagens} pesagens</li>}
          </ul>
          {(plano.jaExistiam.animais + plano.jaExistiam.eventos + plano.jaExistiam.pesagens) > 0 && (
            <p className="sutil">Já estavam no app e não serão repetidos: {plano.jaExistiam.animais} animais, {plano.jaExistiam.eventos} eventos, {plano.jaExistiam.pesagens} pesagens.</p>
          )}
          {plano.avisos.map((a) => <p key={a} className="erro">{a}</p>)}
          <div className="acoes" style={{ justifyContent: 'flex-start' }}>
            <button onClick={importar} disabled={!plano.gravar.length}>
              {plano.gravar.length ? `Importar ${fmtNum(plano.gravar.length)} registros` : 'Nada novo para importar'}
            </button>
            <button className="sec" onClick={() => setPlano(undefined)}>Cancelar</button>
          </div>
        </div>
      )}
      <p><Link to="/config">← Voltar para Ajustes</Link></p>
    </section>
  )
}
