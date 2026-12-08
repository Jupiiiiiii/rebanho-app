// Backend "nuvem": Firebase Auth + Cloud Firestore com cache persistente.
//
// Como o offline funciona aqui:
//  1. persistentLocalCache guarda uma cópia de todos os dados no IndexedDB.
//  2. Uma gravação (setDoc/deleteDoc) é aplicada na cópia local na hora e
//     entra numa fila. O app NÃO espera a resposta do servidor.
//  3. Quando a internet volta, o SDK envia a fila sozinho, e os onSnapshot
//     recebem o que os outros aparelhos gravaram.
//  4. metadata.hasPendingWrites diz se ainda há algo na fila: é o que
//     alimenta o indicador "sincronizado / aguardando internet".
import { initializeApp, type FirebaseOptions } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  browserLocalPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import { connectAuthEmulator } from 'firebase/auth'
import {
  connectFirestoreEmulator,
  collection,
  deleteDoc,
  getDocsFromCache,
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

export function iniciarNuvem(config: FirebaseOptions, fazendaId: string) {
  const app = initializeApp(config)
  // initializeAuth sem "popupRedirectResolver": o getAuth padrão carrega um
  // iframe do Google ao abrir, e com sinal fraco isso trava o login salvo.
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    ignoreUndefinedProperties: true,
  })

  if (import.meta.env.VITE_EMULADOR) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }

  const ref = (col: NomeColecao) => collection(db, 'fazendas', fazendaId, col)
  const falha = (e: unknown) => {
    console.error(e)
    atualizarStatus({ erro: e instanceof Error ? e.message : String(e) })
  }

  definirBackend({
    put: (col, id, dados) => void setDoc(doc(ref(col), id), dados).catch(falha),
    remove: (col, id) => void deleteDoc(doc(ref(col), id)).catch(falha),
    login: async (email, senha) => {
      await signInWithEmailAndPassword(auth, email, senha)
    },
    criarConta: async (email, senha) => {
      await createUserWithEmailAndPassword(auth, email, senha)
    },
    logout: () => signOut(auth),
  })

  atualizarStatus({ modo: 'nuvem' })

  // Com sinal fraco o Firebase Auth pode levar ~10 s para confirmar o login
  // salvo. Guardamos quem entrou por último e já abrimos os dados do aparelho.
  const CHAVE = 'rebanho-ultimo-usuario'
  const lerUltimo = () => {
    try { return localStorage.getItem(CHAVE) } catch { return null }
  }
  const gravarUltimo = (v: string | null) => {
    try { if (v) localStorage.setItem(CHAVE, v); else localStorage.removeItem(CHAVE) } catch { /* sem armazenamento */ }
  }

  let cancelar: Unsubscribe[] = []
  let ativo: string | null = null

  const abrir = (email: string | null) => {
    const chave = email ?? ''
    if (ativo === chave) return
    ativo = chave
    cancelar.forEach((c) => c())
    cancelar = []
    atualizarStatus({ usuario: email, precisaLogin: false, carregado: false, erro: undefined, semServidor: true })
    const pendentes = new Map<NomeColecao, boolean>()
    const doCache = new Map<NomeColecao, boolean>()
    const recebidas = new Set<NomeColecao>()
    const publicar = () =>
      atualizarStatus({
        pendentes: [...pendentes.values()].some(Boolean),
        semServidor: [...doCache.values()].some(Boolean),
      })

    // 1) Mostra na hora o que já está guardado no aparelho. Com sinal fraco
    //    o onSnapshot pode levar dezenas de segundos para desistir da rede.
    void Promise.all(
      COLECOES.map((col) =>
        getDocsFromCache(ref(col))
          .then((snap) => {
            if (!recebidas.has(col))
              atualizarColecao(col, snap.docs.map((d) => ({ ...d.data(), id: d.id })) as never)
          })
          .catch(() => undefined),
      ),
    ).then(() => atualizarStatus({ carregado: true }))
    // Garantia extra: nunca deixa a tela presa em "Carregando".
    setTimeout(() => atualizarStatus({ carregado: true }), 3000)

    // 2) Fica ouvindo a nuvem; quando a conexão existe, atualiza tudo.
    for (const col of COLECOES) {
      cancelar.push(
        onSnapshot(
          ref(col),
          { includeMetadataChanges: true },
          (snap) => {
            recebidas.add(col)
            atualizarColecao(col, snap.docs.map((d) => ({ ...d.data(), id: d.id })) as never)
            pendentes.set(col, snap.metadata.hasPendingWrites)
            doCache.set(col, snap.metadata.fromCache)
            if (recebidas.size === COLECOES.length) atualizarStatus({ carregado: true })
            publicar()
          },
          falha,
        ),
      )
    }
  }

  const ultimo = lerUltimo()
  if (ultimo) abrir(ultimo)

  onAuthStateChanged(auth, (user) => {
    if (!user) {
      ativo = null
      cancelar.forEach((c) => c())
      cancelar = []
      gravarUltimo(null)
      COLECOES.forEach((c) => atualizarColecao(c, []))
      atualizarStatus({ usuario: null, precisaLogin: true, carregado: true, pendentes: false })
      return
    }
    gravarUltimo(user.email ?? 'usuario')
    abrir(user.email ?? 'usuario')
  })
}
