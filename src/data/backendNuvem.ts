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
  runTransaction,
  collection,
  connectFirestoreEmulator,
  doc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Unsubscribe,
} from 'firebase/firestore'
import { atualizarColecao, atualizarStatus, definirBackend } from './store'
import { aparelhoId, aparelhoNome } from './aparelho'
import { COLECOES, type Log, type Mudanca, type NomeColecao } from './types'

type Registro = Record<string, unknown> & { id: string }
interface ItemFila {
  seq?: number
  col: NomeColecao
  id: string
  op: 'put' | 'del'
  dados?: Registro
  // Para a depuração e a mesclagem:
  quando?: string
  existia?: boolean // o registro já existia neste aparelho quando foi alterado
  baseAtualizadoEm?: string // versão em que a alteração foi baseada
  mudancas?: Mudanca[]
}

const IGNORAR = new Set(['id', 'atualizadoEm', '_aparelhoId', '_aparelhoNome'])
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
function diferencas(antes: Registro | undefined, depois: Registro): Mudanca[] {
  const campos = new Set([...Object.keys(antes ?? {}), ...Object.keys(depois)])
  const out: Mudanca[] = []
  for (const c of campos) {
    if (IGNORAR.has(c)) continue
    if (!igual(antes?.[c], depois[c])) out.push({ campo: c, antes: antes?.[c], depois: depois[c] })
  }
  return out
}
// O Firestore não aceita "undefined" dentro de listas: troca por null.
const limpo = <T,>(v: T): T => JSON.parse(JSON.stringify(v, (_k, x) => (x === undefined ? null : x)))

class Espelho extends Dexie {
  fila!: Table<ItemFila, number>
  constructor(nome: string) {
    super(nome)
    this.version(3).stores({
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
  const publicarFila = () =>
    atualizarStatus({
      pendentes: fila.length > 0,
      fila: fila.map((f) => ({ col: f.col, id: f.id, op: f.op, quando: f.quando ?? '', campos: (f.mudancas ?? []).map((m) => m.campo) })),
    })

  const atual = (col: NomeColecao, id: string): Registro | undefined => {
    let r = base.get(col)!.get(id)
    for (const f of fila) if (f.col === col && f.id === id) r = f.op === 'put' ? f.dados : undefined
    return r
  }

  // ---- envio da fila para a nuvem ----
  // Cada item vai numa transação: lê a versão da nuvem, mescla campo a campo
  // e grava junto um registro na coleção "log" (aba Depuração).
  let logado = false
  let usuario: string | null = null
  let enviando = false

  const enviarItem = (item: ItemFila) =>
    runTransaction(db, async (tx) => {
      const d = doc(ref(item.col), item.id)
      const snap = await tx.get(d)
      const nuvem = snap.exists() ? (snap.data() as Registro) : undefined
      const mudouLa = !!nuvem && item.existia && nuvem.atualizadoEm !== item.baseAtualizadoEm
      const outro = nuvem ? { outroAparelho: String(nuvem._aparelhoNome ?? 'outro aparelho'), outroQuando: String(nuvem.atualizadoEm ?? '') } : {}
      const agora = new Date().toISOString()
      const log: Log = {
        id: item.seq + '-' + aparelhoId().slice(0, 8) + '-' + Date.now().toString(36),
        atualizadoEm: agora,
        quando: item.quando ?? agora,
        enviadoEm: agora,
        aparelhoId: aparelhoId(),
        aparelhoNome: aparelhoNome(),
        usuario: usuario ?? undefined,
        col: item.col,
        docId: item.id,
        op: item.op === 'del' ? 'excluir' : item.existia ? 'editar' : 'criar',
        mudancas: item.mudancas ?? [],
      }

      if (item.op === 'del') {
        if (mudouLa) log.conflito = { tipo: 'editado-la', ...outro, resultado: 'Foi editado em outro aparelho, mas a exclusão feita aqui chegou depois e venceu.' }
        if (nuvem) tx.delete(d)
      } else {
        const marca = { atualizadoEm: item.dados!.atualizadoEm, _aparelhoId: aparelhoId(), _aparelhoNome: aparelhoNome() }
        if (!nuvem) {
          if (item.existia) log.conflito = { tipo: 'excluido-la', resultado: 'Tinha sido excluído em outro aparelho; a alteração feita aqui recriou o registro.' }
          tx.set(d, { ...item.dados!, ...marca })
        } else if (!mudouLa) {
          tx.set(d, { ...item.dados!, ...marca })
        } else {
          // Mescla: aplica só os campos que este aparelho mudou sobre a versão da nuvem.
          const final: Registro = { ...nuvem }
          for (const m of item.mudancas ?? []) {
            if (m.depois === undefined) delete final[m.campo]
            else final[m.campo] = m.depois
          }
          const choques = (item.mudancas ?? []).filter((m) => !igual(nuvem[m.campo], m.antes) && !igual(nuvem[m.campo], m.depois))
          log.conflito = choques.length
            ? {
                tipo: 'mesmo-campo', ...outro,
                campos: choques.map((m) => ({ campo: m.campo, base: m.antes, nuvem: nuvem[m.campo], este: m.depois })),
                resultado: 'Os dois aparelhos mudaram o mesmo campo; ficou o valor deste aparelho (chegou por último). Os outros campos foram mesclados.',
              }
            : { tipo: 'campos-diferentes', ...outro, resultado: 'Os dois aparelhos mudaram campos diferentes; as alterações foram mescladas sem perda.' }
          tx.set(d, { ...final, ...marca })
        }
      }
      tx.set(doc(ref('log'), log.id), limpo(log))
    })

  const enviar = async () => {
    if (!logado || enviando) return
    enviando = true
    try {
      while (logado) {
        const item = await local.fila.orderBy('seq').first()
        if (!item) break
        await enviarItem(item)
        await local.fila.delete(item.seq!)
        fila = fila.filter((f) => f.seq !== item.seq)
        publicarFila()
      }
    } catch (e) {
      // Sem conexão a transação falha: tenta de novo mais tarde.
      const code = (e as { code?: string }).code
      if (code !== 'unavailable' && code !== 'failed-precondition') falha(e)
    } finally {
      enviando = false
    }
  }
  setInterval(() => void enviar(), 20000)

  const enfileirar = async (item: ItemFila) => {
    const antes = atual(item.col, item.id)
    item.quando = new Date().toISOString()
    item.existia = !!antes
    item.baseAtualizadoEm = antes?.atualizadoEm as string | undefined
    // Se ainda há alteração pendente deste registro, a base é a última versão da nuvem.
    const pend = fila.filter((f) => f.col === item.col && f.id === item.id)
    if (pend.length) {
      item.existia = pend[0].existia
      item.baseAtualizadoEm = pend[0].baseAtualizadoEm
    }
    item.mudancas = item.op === 'put' ? diferencas(antes, item.dados!) : diferencas(antes, {} as Registro).map((m) => ({ ...m, depois: undefined }))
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
    usuario = user.email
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
