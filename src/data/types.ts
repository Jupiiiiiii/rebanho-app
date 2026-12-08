// Tipos de todas as coleções do app. Cada registro tem um id (UUID gerado no
// próprio aparelho, para funcionar offline) e a data da última alteração.

export interface Base {
  id: string
  atualizadoEm: string
}

export interface Propriedade extends Base {
  nome: string
  cidade?: string
  uf?: string
  areaHa?: number
  obs?: string
}

export interface Campo extends Base {
  nome: string
  propriedadeId?: string
  // Hierarquia: Propriedade > Criadouro > Piquete > Outro (curral, mangueiro…)
  tipo?: 'Criadouro' | 'Piquete' | 'Outro' | 'Pasto' | 'Curral' // Pasto/Curral: nomes antigos
  paiId?: string // Piquete: criadouro; Outro: piquete (ou criadouro)
  areaHa?: number
  obs?: string
}

export interface Especie extends Base {
  nome: string
}

export interface Raca extends Base {
  nome: string
  especieId?: string
}

export interface Categoria extends Base {
  nome: string
  especieId?: string
  sexo?: 'M' | 'F' | ''
  idadeMinMeses?: number
  idadeMaxMeses?: number
}

export interface Vacina extends Base {
  nome: string
  fabricante?: string
  doseMl?: number
  reforcoDias?: number
  carenciaDias?: number
  obs?: string
}

export type StatusAnimal = 'Ativo' | 'Vendido' | 'Morto' | 'Baixa'

export interface Animal extends Base {
  tipo: 'Numerado' | 'Lote'
  numero?: string
  nome?: string
  quantidade?: number
  especieId?: string
  racaId?: string
  categoriaId?: string
  sexo?: 'M' | 'F' | ''
  nascimento?: string
  propriedadeId?: string
  campoId?: string
  mae?: string
  maeId?: string // vínculo com a ficha da mãe (preenchido no registro de parto)
  pai?: string
  status: StatusAnimal
  obs?: string
}

export interface Aplicacao extends Base {
  animalId: string
  vacinaId: string
  data: string
  dose?: string
  loteVacina?: string
  proximaDose?: string
  responsavel?: string
  obs?: string
}

export interface Pesagem extends Base {
  animalId: string
  data: string
  pesoKg: number
  obs?: string
}

export type TipoEventoRepro = 'Cobertura' | 'IATF' | 'Diagnóstico' | 'Parto' | 'Aborto' | 'Desmame' | 'Anotação'

/** Eventos reprodutivos de uma fêmea (e o desmame do bezerro). */
export interface EventoRepro extends Base {
  tipo: TipoEventoRepro
  femeaId: string
  data: string
  touro?: string // Cobertura: touro; IATF: touro do sêmen
  resultado?: 'Prenha' | 'Vazia' // Diagnóstico
  diasGestacao?: number // Diagnóstico (opcional, pelo veterinário)
  bezerroId?: string // Parto / Desmame
  pesoKg?: number // Parto: peso ao nascer; Desmame: peso à desmama
  natimorto?: boolean
  codigo?: string // código escrito na grade (P3, VZ, INS, ok, Cria…)
  obs?: string
}

export interface Mudanca {
  campo: string
  antes?: unknown
  depois?: unknown
}

/** Registro de depuração: uma alteração que chegou à nuvem. */
export interface Log extends Base {
  quando: string // quando foi feita no aparelho
  enviadoEm: string // quando chegou na nuvem
  aparelhoId: string
  aparelhoNome: string
  usuario?: string
  col: string
  docId: string
  op: 'criar' | 'editar' | 'excluir'
  mudancas: Mudanca[]
  conflito?: {
    tipo: 'mesmo-campo' | 'campos-diferentes' | 'excluido-la' | 'editado-la'
    outroAparelho?: string
    outroQuando?: string
    campos?: { campo: string; base?: unknown; nuvem?: unknown; este?: unknown }[]
    resultado: string
  }
}

export interface Colecoes {
  propriedades: Propriedade
  campos: Campo
  especies: Especie
  racas: Raca
  categorias: Categoria
  vacinas: Vacina
  animais: Animal
  aplicacoes: Aplicacao
  pesagens: Pesagem
  eventos: EventoRepro
  log: Log
}

export type NomeColecao = keyof Colecoes
export const COLECOES: NomeColecao[] = [
  'propriedades', 'campos', 'especies', 'racas', 'categorias',
  'vacinas', 'animais', 'aplicacoes', 'pesagens', 'eventos', 'log',
]
