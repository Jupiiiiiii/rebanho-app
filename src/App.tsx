import { Importar } from './pages/Importar'
import { HashRouter, NavLink, Route, Routes } from 'react-router-dom'
import { useStatus } from './data/store'
import { DetalheAnimal, FormAnimal, ListaAnimais } from './pages/Animais'
import { ListaCadastro, MenuCadastros } from './pages/Cadastros'
import { Config, TelaLogin } from './pages/Config'
import { Depuracao } from './pages/Depuracao'
import { RegistrarCobertura, RegistrarDesmame, RegistrarDiagnostico, RegistrarParto, Reproducao } from './pages/Reproducao'
import { Agenda, Inicio } from './pages/Inicio'
import { ConsultaBrinco, MenuManejo, PesagemRapida, Vacinacao } from './pages/Manejo'

function SeloSync() {
  const st = useStatus()
  let cls = 'ok'
  let txt = 'Sincronizado'
  if (st.modo === 'local') { cls = 'local'; txt = 'Só neste aparelho' }
  else if (!st.online || st.semServidor) { cls = 'off'; txt = st.pendentes ? 'Sem conexão · alterações guardadas' : 'Sem conexão' }
  else if (st.pendentes) { cls = 'pend'; txt = 'Enviando…' }
  return <NavLink to="/config" className={`selo-sync ${cls}`} title="Situação da sincronização">{txt}</NavLink>
}

const MENU = [
  { to: '/', icone: '🏠', rotulo: 'Início' },
  { to: '/animais', icone: '🐄', rotulo: 'Animais' },
  { to: '/manejo', icone: '💉', rotulo: 'Manejo' },
  { to: '/reproducao', icone: '🍼', rotulo: 'Reprodução' },
  { to: '/config', icone: '⚙️', rotulo: 'Ajustes' },
]

export default function App() {
  const st = useStatus()
  if (st.modo === 'nuvem' && st.precisaLogin) return <TelaLogin />

  return (
    <HashRouter>
      <header className="topo">
        <NavLink to="/" className="marca">🐄 Rebanho</NavLink>
        <nav className="menu-topo">
          {MENU.map((m) => <NavLink key={m.to} to={m.to} end={m.to === '/'}>{m.rotulo}</NavLink>)}
        </nav>
        <SeloSync />
      </header>
      <main>
        {!st.carregado ? <p className="vazio">Carregando dados…</p> : (
          <Routes>
            <Route path="/" element={<Inicio />} />
            <Route path="/animais" element={<ListaAnimais />} />
            <Route path="/animais/novo" element={<FormAnimal />} />
            <Route path="/animais/:id" element={<DetalheAnimal />} />
            <Route path="/animais/:id/editar" element={<FormAnimal />} />
            <Route path="/manejo" element={<MenuManejo />} />
            <Route path="/manejo/pesagem" element={<PesagemRapida />} />
            <Route path="/manejo/vacinacao" element={<Vacinacao />} />
            <Route path="/manejo/consulta" element={<ConsultaBrinco />} />
            <Route path="/agenda" element={<Agenda />} />
            <Route path="/cadastros" element={<MenuCadastros />} />
            <Route path="/cadastros/:col" element={<ListaCadastro />} />
            <Route path="/config" element={<Config />} />
            <Route path="/depuracao" element={<Depuracao />} />
            <Route path="/importar" element={<Importar />} />
            <Route path="/reproducao" element={<Reproducao />} />
            <Route path="/reproducao/cobertura" element={<RegistrarCobertura />} />
            <Route path="/reproducao/diagnostico" element={<RegistrarDiagnostico />} />
            <Route path="/reproducao/parto" element={<RegistrarParto />} />
            <Route path="/reproducao/desmame" element={<RegistrarDesmame />} />
            <Route path="*" element={<p>Página não encontrada.</p>} />
          </Routes>
        )}
      </main>
      <nav className="menu-baixo">
        {MENU.map((m) => (
          <NavLink key={m.to} to={m.to} end={m.to === '/'}><span>{m.icone}</span>{m.rotulo}</NavLink>
        ))}
      </nav>
    </HashRouter>
  )
}
