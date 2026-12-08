// Backend "nuvem": Firebase Auth + Cloud Firestore, com espelho próprio no aparelho.
//
// Por que um espelho próprio? Ao abrir o app, o Firebase Auth confere o login
// salvo com o servidor. Sem sinal "de verdade" (modo avião com VPN, sinal
// fraco no pasto) essa conferência pode ficar pendurada por até ~30 s, e o
// Firestore não libera nem o cache dele enquanto o login não se resolve.
// Então o app guarda, ele mesmo, no IndexedDB:
//   - espelho: a última cópia de cada coleção que veio da nuvem;
//   - fila: as alterações feitas no aparelho e ainda não confirmadas pela nuvem.
// A tela abre na hora com espelho + fila. Quando o login e a rede respondem,
// a fila é enviada ao Firestore e cada item só sai dela depois que o servidor
// confirma. Assim nada se perde, mesmo fechando o app sem internet.
import Dexie, { type Table } from 'dexie'
import { initializeApp, type FirebaseOptions } from 'firebase/app'
import {
  browserLocalPersistence,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore'
import { atualizarColecao, atualizarStatus, definirBackend } from './store'
import { COLECOES, type NomeColecao } from './types'

type Registro = Record<string, unknown> & { id: string }
interface ItemFila {
  seq?: number
  col: NomeColecao
  id: string
  op: 'put' | 'del'
  dados?: Registro
}

class Espelho extends Dexie {
  fila!: Table<ItemFila, number>
  constructor(nome: string) {
    super(nome)
    this.version(1).stores({
      ...Object.fromEntries(COLECOES.map((c) => [c, 'id'])),
      fila: '++seq, col',
    })
  }
  tabela(col: NomeColecao): Table<Registro, string> {
    return this.table(col)
  }
}

export function iniciarNuvem(config: FirebaseOptions, fazendaId: string) {
  const app = initializeApp(config)
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    ignoreUndefinedProperties: true,
  })
  if (import.meta.env.VITE_EMULADOR) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }

  const local = new Espelho('rebanho-espelho-' + fazendaId)
  const ref = (col: NomeColecao) => collection(db, 'fazendas', fazendaId, col)
  const falha = (e: unknown) => {
    console.error(e)
    atualizarStatus({ erro: e instanceof Error ? e.message : String(e) })
  }

  // ---- memória: base (espelho) + alterações pendentes (fila) ----
  const base = new Map<NomeColecao, Map<string, Registro>>(COLECOES.map((c) => [c, new Map()]))
  let fila: ItemFila[] = []

  const publicarColecao = (col: NomeColecao) => {
    const m = new Map(base.get(col))
    for (const f of fila)
      if (f.col === col) {
        if (f.op === 'put' && f.dados) m.set(f.id, f.dados)
        else m.delete(f.id)
      }
    atualizarColecao(col, [...m.values()] as never)
  }
  const publicarTudo = () => COLECOES.forEach(publicarColecao)
  const publicarFila = () => atualizarStatus({ pendentes: fila.length > 0 })

  // ---- envio da fila para a nuvem ----
  let logado = false
  let enviando = false
  const enviar = async () => {
    if (!logado || enviando) return
    enviando = true
    try {
      while (logado) {
        const item = await local.fila.orderBy('seq').first()
        if (!item) break
        const d = doc(ref(item.col), item.id)
        // setDoc/deleteDoc só resolvem quando o servidor confirma.
        await (item.op === 'put' ? setDoc(d, item.dados!) : deleteDoc(d))
        await local.fila.delete(item.seq!)
        fila = fila.filter((f) => f.seq !== item.seq)
        publicarFila()
      }
    } catch (e) {
      falha(e)
    } finally {
      enviando = false
    }
  }

  const enfileirar = async (item: ItemFila) => {
    const seq = await local.fila.add(item)
    fila.push({ ...item, seq })
    publicarColecao(item.col)
    publicarFila()
    void enviar()
  }

  definirBackend({
    put: (col, id, dados) => void enfileirar({ col, id, op: 'put', dados: { ...(dados as Registro), id } }).catch(falha),
    remove: (col, id) => void enfileirar({ col, id, op: 'del' }).catch(falha),
    login: async (email, senha) => {
      await signInWithEmailAndPassword(auth, email, senha)
    },
    criarConta: async (email, senha) => {
      await createUserWithEmailAndPassword(auth, email, senha)
    },
    logout: async () => {
      await signOut(auth)
    },
  })

  // ---- 1) abre na hora com o que está no aparelho ----
  const CHAVE = 'rebanho-ultimo-usuario'
  const lerUltimo = () => {
    try { return localStorage.getItem(CHAVE) } catch { return null }
  }
  const gravarUltimo = (v: string | null) => {
    try { if (v) localStorage.setItem(CHAVE, v); else localStorage.removeItem(CHAVE) } catch { /* sem armazenamento */ }
  }

  const ultimo = lerUltimo()
  atualizarStatus({ modo: 'nuvem', usuario: ultimo, precisaLogin: false, carregado: false, semServidor: true })
  const carregarEspelho = (async () => {
    for (const col of COLECOES) {
      const itens = await local.tabela(col).toArray()
      base.set(col, new Map(itens.map((i) => [i.id, i])))
    }
    fila = await local.fila.orderBy('seq').toArray()
    publicarTudo()
    publicarFila()
    if (ultimo) atualizarStatus({ carregado: true })
  })().catch(falha)

  // ---- 2) quando o login se confirma, liga a nuvem ----
  let cancelar: Unsubscribe[] = []
  const doCache = new Map<NomeColecao, boolean>()

  onAuthStateChanged(auth, async (user) => {
    await carregarEspelho
    cancelar.forEach((c) => c())
    cancelar = []
    if (!user) {
      logado = false
      gravarUltimo(null)
      // Saiu da conta: apaga a cópia local (mantém a fila, caso tenha algo não enviado).
      await Promise.all(COLECOES.map((c) => local.tabela(c).clear()))
      COLECOES.forEach((c) => base.set(c, new Map()))
      publicarTudo()
      atualizarStatus({ usuario: null, precisaLogin: true, carregado: true })
      return
    }
    logado = true
    gravarUltimo(user.email ?? 'usuario')
    atualizarStatus({ usuario: user.email, precisaLogin: false, carregado: true })
    void enviar()

    for (const col of COLECOES) {
      cancelar.push(
        onSnapshot(
          ref(col),
          { includeMetadataChanges: true },
          (snap) => {
            const docs = snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Registro)
            const m = base.get(col)!
            if (snap.metadata.fromCache) {
              // Dado do cache do Firestore: só acrescenta, nunca apaga o espelho.
              for (const d of docs) m.set(d.id, d)
            } else {
              base.set(col, new Map(docs.map((d) => [d.id, d])))
              void local.transaction('rw', local.tabela(col), async () => {
                await local.tabela(col).clear()
                await local.tabela(col).bulkPut(docs)
              })
            }
            publicarColecao(col)
            doCache.set(col, snap.metadata.fromCache)
            atualizarStatus({ semServidor: COLECOES.some((c) => doCache.get(c) !== false) })
            if (!snap.metadata.fromCache) void enviar()
          },
          falha,
        ),
      )
    }
  })

  // Ao voltar a internet, tenta enviar de novo.
  window.addEventListener('online', () => void enviar())
}
