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
  tipo?: 'Pasto' | 'Criadouro' | 'Curral' | 'Piquete' | 'Outro'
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
}

export type NomeColecao = keyof Colecoes
export const COLECOES: NomeColecao[] = [
  'propriedades', 'campos', 'especies', 'racas', 'categorias',
  'vacinas', 'animais', 'aplicacoes', 'pesagens',
]
