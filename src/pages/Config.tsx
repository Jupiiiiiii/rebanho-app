import { Link } from 'react-router-dom'
import { useState, type FormEvent } from 'react'
import { getBackend, lerColecao, salvar, useStatus } from '../data/store'
import { COLECOES, type NomeColecao } from '../data/types'

export function TelaLogin() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)

  const entrar = async (e: FormEvent, criar = false) => {
    e.preventDefault()
    setErro('')
    setCarregando(true)
    try {
      const b = getBackend()
      await (criar ? b?.criarConta?.(email, senha) : b?.login?.(email, senha))
    } catch (err) {
      const c = (err as { code?: string }).code ?? ''
      setErro(
        c.includes('network') ? 'Sem internet. O primeiro login precisa de conexão; depois o app funciona offline.'
        : c.includes('invalid') || c.includes('wrong') || c.includes('not-found') ? 'E-mail ou senha incorretos.'
        : c.includes('email-already') ? 'Este e-mail já tem conta. Use “Entrar”.'
        : c.includes('weak-password') ? 'A senha precisa de pelo menos 6 caracteres.'
        : String(err),
      )
    } finally {
      setCarregando(false)
    }
  }

  return (
    <div className="login">
      <div className="cartao">
        <h1>🐄 Rebanho</h1>
        <p className="sutil">Fazenda São Pedro</p>
        <form className="form" onSubmit={(e) => entrar(e)}>
          <label><span>E-mail</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></label>
          <label><span>Senha</span><input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required autoComplete="current-password" /></label>
          {erro && <p className="erro">{erro}</p>}
          <div className="acoes">
            <button type="button" className="sec" disabled={carregando} onClick={(e) => entrar(e, true)}>Criar conta</button>
            <button type="submit" disabled={carregando}>Entrar</button>
          </div>
        </form>
        <p className="sutil"><small>Você só precisa entrar uma vez com internet. Depois o app abre e funciona no pasto, sem sinal.</small></p>
      </div>
    </div>
  )
}

export function Config() {
  const st = useStatus()
  const [msg, setMsg] = useState('')

  const exportar = () => {
    const dados = Object.fromEntries(COLECOES.map((c) => [c, lerColecao(c)]))
    const blob = new Blob([JSON.stringify({ versao: 1, exportadoEm: new Date().toISOString(), dados }, null, 1)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `rebanho-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importar = async (arq?: File) => {
    if (!arq) return
    try {
      const json = JSON.parse(await arq.text())
      const dados = json.dados as Record<NomeColecao, { id: string }[]>
      let n = 0
      for (const c of COLECOES) for (const item of dados[c] ?? []) { salvar(c, item as never); n++ }
      setMsg(`${n} registros restaurados.`)
    } catch (e) {
      setMsg('Arquivo inválido: ' + String(e))
    }
  }

  return (
    <section>
      <h1>⚙️ Configurações</h1>
      <div className="cartao">
        <h2>Sincronização</h2>
        {st.modo === 'local' ? (
          <p>📱 <strong>Modo local:</strong> os dados ficam só neste aparelho. A nuvem ainda não foi configurada.</p>
        ) : (
          <>
            <p>☁️ Conectado como <strong>{st.usuario}</strong></p>
            <p>
              {!st.online || st.semServidor ? '📴 Sem internet. Tudo que você registrar fica guardado e será enviado quando a conexão voltar.'
                : st.pendentes ? '⏳ Enviando alterações para a nuvem…'
                : '✅ Tudo sincronizado com a nuvem.'}
            </p>
            <div className="acoes" style={{ justifyContent: 'flex-start' }}>
              <Link to="/depuracao" className="botao">🐞 Depuração</Link>
              <button className="sec" onClick={() => getBackend()?.logout?.()}>Sair da conta</button>
            </div>
          </>
        )}
        {st.erro && <p className="erro">Último erro: {st.erro}</p>}
      </div>
      <div className="cartao">
        <h2>Cadastros</h2>
        <p>Propriedades, campos, raças, categorias e vacinas.</p>
        <Link to="/cadastros" className="botao sec">📋 Abrir cadastros</Link>
      </div>
      <div className="cartao">
        <h2>Importar planilhas</h2>
        <p>Traz para o app os dados das planilhas antigas (vacas, bezerros, vendas e pesagens).</p>
        <Link to="/importar" className="botao sec">📥 Importar planilhas</Link>
      </div>
      <div className="cartao">
        <h2>Backup</h2>
        <p>Baixe uma cópia de todos os dados em um arquivo, ou restaure a partir de um backup.</p>
        <div className="acoes" style={{ justifyContent: 'flex-start' }}>
          <button onClick={exportar}>Baixar backup</button>
          <label className="botao sec">
            Restaurar backup
            <input type="file" accept="application/json,.json" hidden onChange={(e) => importar(e.target.files?.[0])} />
          </label>
        </div>
        {msg && <p className="sucesso">{msg}</p>}
      </div>
    </section>
  )
}
