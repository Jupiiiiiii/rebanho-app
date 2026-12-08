// Identidade deste aparelho, para a aba Depuração saber quem fez cada alteração.
import { novoId } from './store'

const K_ID = 'rebanho-aparelho-id'
const K_NOME = 'rebanho-aparelho-nome'

function ler(k: string) {
  try { return localStorage.getItem(k) } catch { return null }
}
function gravar(k: string, v: string) {
  try { localStorage.setItem(k, v) } catch { /* sem armazenamento */ }
}

function nomePadrao() {
  const ua = navigator.userAgent
  const tipo = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) ? 'Tablet'
    : /Mobi|Android|iPhone/i.test(ua) ? 'Celular' : 'Computador'
  return `${tipo} ${aparelhoId().slice(0, 4).toUpperCase()}`
}

export function aparelhoId() {
  let id = ler(K_ID)
  if (!id) { id = novoId(); gravar(K_ID, id) }
  return id
}

export function aparelhoNome() {
  return ler(K_NOME) || nomePadrao()
}

export function definirAparelhoNome(nome: string) {
  gravar(K_NOME, nome.trim() || nomePadrao())
}
