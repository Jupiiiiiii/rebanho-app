// Cadastros iniciais sugeridos (o "Passos Iniciais" do sistema antigo).
import { salvar } from './store'

const RACAS: Record<string, string[]> = {
  Bovino: ['Nelore', 'Angus', 'Brahman', 'Gir', 'Girolando', 'Holandês', 'Tabapuã', 'Senepol', 'Mestiço'],
  Equino: ['Mangalarga Marchador', 'Quarto de Milha', 'Crioulo', 'SRD'],
  Ovino: ['Santa Inês', 'Dorper', 'Texel'],
  Caprino: ['Boer', 'Saanen', 'SRD'],
  Suíno: ['Large White', 'Landrace', 'Duroc'],
}

const CATEGORIAS_BOVINAS: { nome: string; sexo: 'M' | 'F'; min: number; max?: number }[] = [
  { nome: 'Bezerro', sexo: 'M', min: 0, max: 12 },
  { nome: 'Bezerra', sexo: 'F', min: 0, max: 12 },
  { nome: 'Garrote', sexo: 'M', min: 12, max: 24 },
  { nome: 'Novilha', sexo: 'F', min: 12, max: 36 },
  { nome: 'Boi', sexo: 'M', min: 24 },
  { nome: 'Vaca', sexo: 'F', min: 36 },
  { nome: 'Touro', sexo: 'M', min: 24 },
]

const VACINAS = [
  { nome: 'Febre Aftosa', reforcoDias: 180, doseMl: 2 },
  { nome: 'Brucelose (B19)', doseMl: 2 },
  { nome: 'Raiva', reforcoDias: 365, doseMl: 2 },
  { nome: 'Clostridioses (Polivalente)', reforcoDias: 365, doseMl: 5 },
  { nome: 'Vermífugo (Ivermectina)', reforcoDias: 90, carenciaDias: 35 },
]

export function criarCadastrosIniciais() {
  const especies: Record<string, string> = {}
  for (const nome of Object.keys(RACAS)) especies[nome] = salvar('especies', { nome })
  for (const [esp, racas] of Object.entries(RACAS))
    for (const nome of racas) salvar('racas', { nome, especieId: especies[esp] })
  for (const c of CATEGORIAS_BOVINAS)
    salvar('categorias', {
      nome: c.nome,
      sexo: c.sexo,
      idadeMinMeses: c.min,
      idadeMaxMeses: c.max,
      especieId: especies.Bovino,
    })
  for (const v of VACINAS) salvar('vacinas', v)
  const prop = salvar('propriedades', { nome: 'Fazenda São Pedro' })
  const cri = salvar('campos', { nome: 'Sede', tipo: 'Criadouro', propriedadeId: prop })
  const piq = salvar('campos', { nome: 'Pasto 1', tipo: 'Piquete', paiId: cri, propriedadeId: prop })
  salvar('campos', { nome: 'Curral', tipo: 'Outro', paiId: piq, propriedadeId: prop })
}
