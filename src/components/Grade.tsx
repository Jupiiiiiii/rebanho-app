// Grade no estilo da planilha "Diagnóstico de Prenhez": uma linha por animal,
// uma coluna por data de manejo, com os códigos (P3, VZ, INS, Cria, ok…) e as
// mesmas cores. Mostra o que veio das planilhas antigas (campo Obs) junto com
// o que foi lançado no app, e permite lançar uma coluna nova.
import { Fragment, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { salvar, useColecao } from '../data/store'
import type { Animal, EventoRepro } from '../data/types'
import { fmtNum, hoje } from '../util'

const MESES: Record<string, number> = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 }

interface Coluna { chave: string; ordem: string; rotulo: string }
type Celula = { codigo: string; fonte: 'planilha' | 'app' }

/** Lê "Histórico …: 17/10/2025: Cria · mai/25: vc" do Obs da importação. */
function codigosDaPlanilha(a: Animal): { col: Coluna; codigo: string }[] {
  const out: { col: Coluna; codigo: string }[] = []
  for (const linha of (a.obs ?? '').split('\n')) {
    if (!linha.startsWith('Histórico')) continue
    const corpo = linha.slice(linha.indexOf(':') + 1)
    for (const parte of corpo.split(' · ')) {
      const m = parte.trim().match(/^(.+?):\s+(.+)$/)
      if (!m) continue
      const [, rot, cod] = m
      if (/kg/.test(cod) || /^brincado|^manejo em/.test(cod)) continue
      const d = rot.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
      if (d) {
        const iso = `${d[3]}-${d[2]}-${d[1]}`
        out.push({ col: { chave: iso, ordem: iso, rotulo: `${d[1]}/${d[2]}/${d[3].slice(2)}` }, codigo: cod })
        continue
      }
      const mm = rot.match(/^([A-Za-zç]{3})\w*\/(\d{2})$/)
      const mes = mm && MESES[mm[1].toLowerCase()]
      if (mm && mes) {
        const ordem = `20${mm[2]}-${String(mes).padStart(2, '0')}-00`
        out.push({ col: { chave: ordem, ordem, rotulo: `${mm[1].toLowerCase()}/${mm[2]}` }, codigo: cod })
      }
      // Colunas sem data nenhuma ficam só no Obs.
    }
  }
  return out
}

/** Código que representa um evento do app na grade. */
function codigoDoEvento(e: EventoRepro, filhoDe: boolean): string | undefined {
  if (e.codigo) return e.codigo
  if (filhoDe) return undefined
  switch (e.tipo) {
    case 'Diagnóstico':
      return e.resultado === 'Prenha' ? (e.diasGestacao ? `P${Math.round(e.diasGestacao / 30)}` : 'P') : 'VZ'
    case 'IATF': return 'INS'
    case 'Cobertura': return 'tou'
    // Parto e desmame caem em datas diferentes para cada vaca e espalhariam a grade;
    // eles aparecem no histórico do animal.
    default: return undefined
  }
}

/** Cor da célula, como na planilha. */
export function corCodigo(c: string) {
  const s = c.toUpperCase().replace('*', '').trim()
  if (/^(VZ|VD|V$)/.test(s)) return 'g-vazia'
  if (/^P\d*D?$/.test(s) || s === 'OKP' || s === 'PRENHA') return 'g-prenha'
  if (/INS/.test(s)) return 'g-ins'
  if (/^VC|VACIN|^\d+ ?KG$/.test(s)) return 'g-vacina'
  return ''
}

/** Transforma o código digitado no evento certo. */
function eventoDoCodigo(cod: string): Omit<EventoRepro, 'id' | 'atualizadoEm' | 'femeaId' | 'data'> {
  const s = cod.toUpperCase().replace('*', '').trim()
  const p = s.match(/^P(\d+)$/)
  if (p) return { tipo: 'Diagnóstico', resultado: 'Prenha', diasGestacao: Number(p[1]) * 30, codigo: cod }
  if (s === 'P') return { tipo: 'Diagnóstico', resultado: 'Prenha', codigo: cod }
  if (['VZ', 'VZV', 'V'].includes(s)) return { tipo: 'Diagnóstico', resultado: 'Vazia', codigo: cod }
  if (['VZC', 'VZN'].includes(s)) return { tipo: 'Diagnóstico', resultado: 'Vazia', obs: 'vazia com cria', codigo: cod }
  if (['VD', 'VZD'].includes(s)) return { tipo: 'Diagnóstico', resultado: 'Vazia', obs: 'descarte', codigo: cod }
  if (s === 'INS') return { tipo: 'IATF', codigo: cod }
  if (s === 'TOU') return { tipo: 'Cobertura', codigo: cod }
  return { tipo: 'Anotação', codigo: cod }
}

export function Grade({ lista }: { lista: Animal[] }) {
  const eventos = useColecao('eventos')
  const aplicacoes = useColecao('aplicacoes')
  const [lancando, setLancando] = useState(false)
  const [data, setData] = useState(hoje())
  const [novos, setNovos] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState('')

  const { colunas, celulas } = useMemo(() => {
    const ids = new Set(lista.map((a) => a.id))
    const cols = new Map<string, Coluna>()
    const cel = new Map<string, Celula[]>() // `${animalId}|${coluna}`
    const por = (a: string, c: Coluna, v: Celula) => {
      if (!cols.has(c.chave)) cols.set(c.chave, c)
      const k = `${a}|${c.chave}`
      const atual = cel.get(k) ?? []
      if (!atual.some((x) => x.codigo.toLowerCase() === v.codigo.toLowerCase())) cel.set(k, [...atual, v])
    }
    const colData = (iso: string): Coluna => ({ chave: iso, ordem: iso, rotulo: `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` })
    for (const a of lista) for (const { col, codigo } of codigosDaPlanilha(a)) por(a.id, col, { codigo, fonte: 'planilha' })
    for (const e of eventos) {
      for (const [id, filho] of [[e.femeaId, false], [e.bezerroId, true]] as const) {
        if (!id || !ids.has(id)) continue
        const c = codigoDoEvento(e, filho)
        if (!c) continue
        const k = `${id}|${e.data}`
        // Diagnóstico importado da planilha já aparece com o código original
        if (!e.codigo && cel.get(k)?.some((x) => x.fonte === 'planilha')) continue
        por(id, colData(e.data), { codigo: c, fonte: 'app' })
      }
    }
    for (const v of aplicacoes) if (ids.has(v.animalId)) por(v.animalId, colData(v.data), { codigo: 'vc', fonte: 'app' })
    const colunas = [...cols.values()].sort((x, y) => x.ordem.localeCompare(y.ordem))
    return { colunas, celulas: cel }
  }, [lista, eventos, aplicacoes])

  const gravar = () => {
    let n = 0
    for (const a of lista) {
      const cod = (novos[a.id] ?? '').trim()
      if (!cod) continue
      salvar('eventos', { ...eventoDoCodigo(cod), femeaId: a.id, data })
      n++
    }
    setMsg(`${n} ${n === 1 ? 'código lançado' : 'códigos lançados'} em ${data.split('-').reverse().join('/')}.`)
    setNovos({})
    setLancando(false)
  }

  const desc = (a: Animal) => {
    const l = (a.obs ?? '').split('\n').find((x) => /^(Descrição|Pelagem)/.test(x))
    return l ? l.replace(/^[^:]*:\s*/, '') : ''
  }

  return (
    <div>
      <div className="acoes" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
        {!lancando ? (
          <button onClick={() => { setLancando(true); setMsg('') }}>＋ Lançar manejo na grade</button>
        ) : (
          <>
            <label className="data-grade">Data <input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
            <button onClick={gravar}>Salvar códigos</button>
            <button className="sec" onClick={() => { setLancando(false); setNovos({}) }}>Cancelar</button>
          </>
        )}
      </div>
      {lancando && <p className="sutil"><small>Escreva como na planilha: P3, VZ, VZC, VD, INS, tou, ok, Cria… P e VZ viram diagnóstico, INS vira IATF e tou vira monta natural. O resto fica como anotação.</small></p>}
      {msg && <p className="sucesso">✅ {msg}</p>}
      <div className="grade-rolagem">
        <table className="grade">
          <thead>
            <tr>
              <th className="g-fixa">Nr</th>
              <th className="g-fixa g-brinco">Brinco</th>
              <th>M/A</th>
              {colunas.map((c) => {
                const [d, ano] = c.rotulo.includes('/') && c.rotulo.split('/').length === 3
                  ? [c.rotulo.slice(0, 5), c.rotulo.slice(6)] : [c.rotulo, '']
                return <th key={c.chave} className="g-cod" title={c.rotulo}>{d}{ano && <small>{ano}</small>}</th>
              })}
              {lancando && <th className="g-nova g-cod">{data.split('-').reverse().join('/').slice(0, 5)}<small>{data.slice(2, 4)}</small></th>}
            </tr>
          </thead>
          <tbody>
            {lista.map((a, i) => (
              <tr key={a.id}>
                <td className="g-fixa">{i + 1}</td>
                <td className="g-fixa g-brinco"><Link to={`/animais/${a.id}`}>{a.numero ?? a.nome}</Link></td>
                <td className="g-desc">{desc(a)}</td>
                {colunas.map((c) => {
                  const v = celulas.get(`${a.id}|${c.chave}`) ?? []
                  return (
                    <td key={c.chave} className={`g-cod ${v[0] ? corCodigo(v[0].codigo) : ''}`} title={v.map((x) => x.codigo).join(' ')}>
                      {v.map((x, k) => <Fragment key={k}>{k > 0 && ' '}{x.codigo}</Fragment>)}
                    </td>
                  )
                })}
                {lancando && (
                  <td className="g-nova g-cod">
                    <input maxLength={6} value={novos[a.id] ?? ''} onChange={(e) => setNovos({ ...novos, [a.id]: e.target.value })} aria-label={`Código ${a.numero}`} autoCapitalize="off" />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sutil"><small>{lista.length} animais · {fmtNum(colunas.length)} colunas. 🟩 prenha · 🟥 vazia · 🟨 inseminação · 🟦 vacina.</small></p>
    </div>
  )
}
