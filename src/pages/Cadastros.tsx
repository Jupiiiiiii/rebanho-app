import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Formulario, opcoesDe, opcoesFixas, type Campo } from '../components/Formulario'
import { excluir, salvar, useColecao } from '../data/store'
import type { NomeColecao } from '../data/types'
import { porId } from '../util'

type ColCadastro = 'propriedades' | 'campos' | 'especies' | 'racas' | 'categorias' | 'vacinas'

const TITULOS: Record<ColCadastro, { titulo: string; singular: string; icone: string }> = {
  propriedades: { titulo: 'Propriedades', singular: 'propriedade', icone: '🏡' },
  campos: { titulo: 'Campos e Criadouros', singular: 'campo', icone: '🌾' },
  especies: { titulo: 'Espécies', singular: 'espécie', icone: '🐾' },
  racas: { titulo: 'Raças', singular: 'raça', icone: '🧬' },
  categorias: { titulo: 'Categorias', singular: 'categoria', icone: '🏷️' },
  vacinas: { titulo: 'Vacinas e Medicamentos', singular: 'vacina', icone: '💉' },
}

export function MenuCadastros() {
  return (
    <section>
      <h1>Cadastros</h1>
      <div className="menu-grade">
        {(Object.keys(TITULOS) as ColCadastro[]).map((c) => (
          <Link key={c} to={`/cadastros/${c}`} className="cartao-link">
            <span className="icone">{TITULOS[c].icone}</span>
            {TITULOS[c].titulo}
          </Link>
        ))}
      </div>
    </section>
  )
}

function useCamposDe(col: ColCadastro): { campos: Campo[]; colunas: { rotulo: string; valor: (i: Record<string, unknown>) => string }[] } {
  const propriedades = useColecao('propriedades')
  const especies = useColecao('especies')
  const mapaProp = porId(propriedades)
  const mapaEsp = porId(especies)
  const nomeEsp = (i: Record<string, unknown>) => mapaEsp.get(i.especieId as string)?.nome ?? '—'
  const txt = (k: string) => (i: Record<string, unknown>) => (i[k] === undefined ? '—' : String(i[k]))
  switch (col) {
    case 'propriedades':
      return {
        campos: [
          { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
          { nome: 'cidade', rotulo: 'Cidade' },
          { nome: 'uf', rotulo: 'UF' },
          { nome: 'areaHa', rotulo: 'Área (ha)', tipo: 'numero' },
          { nome: 'obs', rotulo: 'Observações', tipo: 'area' },
        ],
        colunas: [
          { rotulo: 'Cidade', valor: (i) => [i.cidade, i.uf].filter(Boolean).join('/') || '—' },
          { rotulo: 'Área (ha)', valor: txt('areaHa') },
        ],
      }
    case 'campos':
      return {
        campos: [
          { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
          { nome: 'tipo', rotulo: 'Tipo', tipo: 'select', opcoes: opcoesFixas('Pasto', 'Criadouro', 'Curral', 'Piquete', 'Outro') },
          { nome: 'propriedadeId', rotulo: 'Propriedade', tipo: 'select', opcoes: opcoesDe(propriedades) },
          { nome: 'areaHa', rotulo: 'Área (ha)', tipo: 'numero' },
          { nome: 'obs', rotulo: 'Observações', tipo: 'area' },
        ],
        colunas: [
          { rotulo: 'Tipo', valor: txt('tipo') },
          { rotulo: 'Propriedade', valor: (i) => mapaProp.get(i.propriedadeId as string)?.nome ?? '—' },
        ],
      }
    case 'especies':
      return { campos: [{ nome: 'nome', rotulo: 'Nome', obrigatorio: true }], colunas: [] }
    case 'racas':
      return {
        campos: [
          { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
          { nome: 'especieId', rotulo: 'Espécie', tipo: 'select', opcoes: opcoesDe(especies) },
        ],
        colunas: [{ rotulo: 'Espécie', valor: nomeEsp }],
      }
    case 'categorias':
      return {
        campos: [
          { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
          { nome: 'especieId', rotulo: 'Espécie', tipo: 'select', opcoes: opcoesDe(especies) },
          { nome: 'sexo', rotulo: 'Sexo', tipo: 'select', opcoes: [{ valor: 'M', rotulo: 'Macho' }, { valor: 'F', rotulo: 'Fêmea' }] },
          { nome: 'idadeMinMeses', rotulo: 'Idade mínima (meses)', tipo: 'numero' },
          { nome: 'idadeMaxMeses', rotulo: 'Idade máxima (meses)', tipo: 'numero', dica: 'Vazio = sem limite' },
        ],
        colunas: [
          { rotulo: 'Espécie', valor: nomeEsp },
          { rotulo: 'Sexo', valor: txt('sexo') },
          {
            rotulo: 'Idade (meses)',
            valor: (i) => `${i.idadeMinMeses ?? 0}${i.idadeMaxMeses !== undefined ? '–' + i.idadeMaxMeses : '+'}`,
          },
        ],
      }
    case 'vacinas':
      return {
        campos: [
          { nome: 'nome', rotulo: 'Nome', obrigatorio: true },
          { nome: 'fabricante', rotulo: 'Fabricante' },
          { nome: 'doseMl', rotulo: 'Dose padrão (ml)', tipo: 'numero' },
          { nome: 'reforcoDias', rotulo: 'Reforço a cada (dias)', tipo: 'numero', dica: 'Usado para calcular a próxima dose' },
          { nome: 'carenciaDias', rotulo: 'Carência (dias)', tipo: 'numero' },
          { nome: 'obs', rotulo: 'Observações', tipo: 'area' },
        ],
        colunas: [
          { rotulo: 'Dose (ml)', valor: txt('doseMl') },
          { rotulo: 'Reforço (dias)', valor: txt('reforcoDias') },
        ],
      }
  }
}

export function ListaCadastro() {
  const col = useParams().col as ColCadastro
  const itens = useColecao(col as NomeColecao) as unknown as Record<string, unknown>[]
  const { campos, colunas } = useCamposDe(col)
  const [editando, setEditando] = useState<Record<string, unknown> | null>(null)
  const info = TITULOS[col]
  if (!info) return <p>Cadastro não encontrado.</p>

  const ordenados = [...itens].sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'))

  return (
    <section>
      <p className="migalha">
        <Link to="/cadastros">Cadastros</Link> ›
      </p>
      <div className="titulo-linha">
        <h1>
          {info.icone} {info.titulo}
        </h1>
        {!editando && <button onClick={() => setEditando({})}>+ Novo</button>}
      </div>

      {editando && (
        <div className="cartao">
          <h2>{editando.id ? 'Editar' : 'Nova'} {info.singular}</h2>
          <Formulario
            key={String(editando.id ?? 'novo')}
            campos={campos}
            inicial={editando}
            aoCancelar={() => setEditando(null)}
            aoSalvar={(v) => {
              salvar(col, v as never)
              setEditando(null)
            }}
          />
        </div>
      )}

      {ordenados.length === 0 ? (
        <p className="vazio">Nenhum registro ainda.</p>
      ) : (
        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                {colunas.map((c) => (
                  <th key={c.rotulo}>{c.rotulo}</th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {ordenados.map((i) => (
                <tr key={String(i.id)}>
                  <td>{String(i.nome)}</td>
                  {colunas.map((c) => (
                    <td key={c.rotulo}>{c.valor(i)}</td>
                  ))}
                  <td className="acoes-linha">
                    <button className="sec peq" onClick={() => setEditando(i)}>
                      Editar
                    </button>
                    <button
                      className="perigo peq"
                      onClick={() => {
                        if (confirm(`Excluir "${String(i.nome)}"?`)) excluir(col, String(i.id))
                      }}
                    >
                      Excluir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
