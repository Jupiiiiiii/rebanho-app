import { useState, type FormEvent } from 'react'

export interface Opcao {
  valor: string
  rotulo: string
}

export interface Campo {
  nome: string
  rotulo: string
  tipo?: 'texto' | 'numero' | 'data' | 'select' | 'area'
  opcoes?: Opcao[] | ((valores: Record<string, unknown>) => Opcao[])
  obrigatorio?: boolean
  dica?: string
  largura?: 'meia' | 'inteira'
  mostrarSe?: (valores: Record<string, unknown>) => boolean
}

interface Props {
  campos: Campo[]
  inicial: Record<string, unknown>
  aoSalvar: (valores: Record<string, unknown>) => void
  aoCancelar?: () => void
  textoSalvar?: string
}

export function Formulario({ campos, inicial, aoSalvar, aoCancelar, textoSalvar = 'Salvar' }: Props) {
  const [valores, setValores] = useState<Record<string, unknown>>(inicial)

  const mudar = (nome: string, v: unknown) => setValores((s) => ({ ...s, [nome]: v }))

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const out: Record<string, unknown> = { ...valores }
    for (const c of campos) {
      if (c.tipo === 'numero') {
        const bruto = valores[c.nome]
        out[c.nome] =
          bruto === '' || bruto === undefined || bruto === null
            ? undefined
            : Number(String(bruto).replace(',', '.'))
      }
    }
    aoSalvar(out)
  }

  return (
    <form className="form" onSubmit={enviar}>
      <div className="grade">
        {campos
          .filter((c) => !c.mostrarSe || c.mostrarSe(valores))
          .map((c) => {
            const v = (valores[c.nome] ?? '') as string | number
            const id = 'f-' + c.nome
            let controle
            if (c.tipo === 'select') {
              controle = (
                <select id={id} value={String(v)} required={c.obrigatorio} onChange={(e) => mudar(c.nome, e.target.value)}>
                  <option value="">—</option>
                  {(typeof c.opcoes === 'function' ? c.opcoes(valores) : c.opcoes)?.map((o) => (
                    <option key={o.valor} value={o.valor}>
                      {o.rotulo}
                    </option>
                  ))}
                </select>
              )
            } else if (c.tipo === 'area') {
              controle = <textarea id={id} rows={3} value={String(v)} onChange={(e) => mudar(c.nome, e.target.value)} />
            } else {
              controle = (
                <input
                  id={id}
                  type={c.tipo === 'data' ? 'date' : 'text'}
                  inputMode={c.tipo === 'numero' ? 'decimal' : undefined}
                  value={String(v)}
                  required={c.obrigatorio}
                  onChange={(e) => mudar(c.nome, e.target.value)}
                />
              )
            }
            return (
              <label key={c.nome} htmlFor={id} className={c.largura === 'inteira' || c.tipo === 'area' ? 'inteira' : ''}>
                <span>
                  {c.rotulo}
                  {c.obrigatorio && ' *'}
                </span>
                {controle}
                {c.dica && <small>{c.dica}</small>}
              </label>
            )
          })}
      </div>
      <div className="acoes">
        {aoCancelar && (
          <button type="button" className="sec" onClick={aoCancelar}>
            Cancelar
          </button>
        )}
        <button type="submit">{textoSalvar}</button>
      </div>
    </form>
  )
}

export const opcoesDe = <T extends { id: string; nome: string }>(itens: T[]): Opcao[] =>
  [...itens].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((i) => ({ valor: i.id, rotulo: i.nome }))

export const opcoesFixas = (...vs: string[]): Opcao[] => vs.map((v) => ({ valor: v, rotulo: v }))
