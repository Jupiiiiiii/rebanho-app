// Backend "só neste aparelho": guarda tudo no IndexedDB com o Dexie.
import Dexie, { liveQuery, type Table } from 'dexie'
import { atualizarColecao, atualizarStatus, definirBackend } from './store'
import { COLECOES, type NomeColecao } from './types'

class BancoLocal extends Dexie {
  constructor() {
    super('rebanho-local')
    this.version(3).stores(Object.fromEntries(COLECOES.map((c) => [c, 'id'])))
  }
  tabela(col: NomeColecao): Table<Record<string, unknown>, string> {
    return this.table(col)
  }
}

export function iniciarLocal() {
  const db = new BancoLocal()
  definirBackend({
    put: (col, id, dados) => void db.tabela(col).put({ ...dados, id }),
    remove: (col, id) => void db.tabela(col).delete(id),
  })
  let faltam = COLECOES.length
  for (const col of COLECOES) {
    let primeira = true
    liveQuery(() => db.tabela(col).toArray()).subscribe({
      next: (itens) => {
        atualizarColecao(col, itens as never)
        if (primeira) {
          primeira = false
          if (--faltam === 0) atualizarStatus({ carregado: true })
        }
      },
      error: (e) => atualizarStatus({ erro: String(e) }),
    })
  }
  atualizarStatus({ modo: 'local', precisaLogin: false })
}
