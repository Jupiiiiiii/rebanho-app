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
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import {
  collection,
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

export function iniciarNuvem(config: FirebaseOptions, fazendaId: string) {
  const app = initializeApp(config)
  const auth = getAuth(app)
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    ignoreUndefinedProperties: true,
  })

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

  let cancelar: Unsubscribe[] = []
  onAuthStateChanged(auth, (user) => {
    cancelar.forEach((c) => c())
    cancelar = []
    if (!user) {
      COLECOES.forEach((c) => atualizarColecao(c, []))
      atualizarStatus({ usuario: null, precisaLogin: true, carregado: true, pendentes: false })
      return
    }
    atualizarStatus({ usuario: user.email, precisaLogin: false, carregado: false, erro: undefined })

    const pendentes = new Map<NomeColecao, boolean>()
    const carregadas = new Set<NomeColecao>()
    for (const col of COLECOES) {
      cancelar.push(
        onSnapshot(
          ref(col),
          { includeMetadataChanges: true },
          (snap) => {
            atualizarColecao(col, snap.docs.map((d) => ({ ...d.data(), id: d.id })) as never)
            pendentes.set(col, snap.metadata.hasPendingWrites)
            carregadas.add(col)
            atualizarStatus({
              pendentes: [...pendentes.values()].some(Boolean),
              carregado: carregadas.size === COLECOES.length,
            })
          },
          falha,
        ),
      )
    }
  })
}
