# Rebanho · Fazenda São Pedro

App de controle de rebanho que **funciona sem internet** (no pasto) e sincroniza com a nuvem quando a conexão volta. Substitui o A3 Pecuária 2012.

É um PWA: abre no navegador e pode ser **instalado** no celular, tablet ou PC (menu do navegador > "Instalar app" / "Adicionar à tela inicial").

## O que já tem (MVP)
- **Início:** total de cabeças, vacinas atrasadas e próximas, aviso de animais que mudaram de categoria pela idade.
- **Animais:** numerados (brinco) e lotes sem numeração; busca, filtros por situação, campo e categoria; ficha com pesagens (variação e ganho médio diário) e vacinas.
- **Manejo:** pesagem rápida (número + peso + Enter) e vacinação individual ou em lote, com próxima dose calculada.
- **Cadastros:** propriedades, campos/criadouros, espécies, raças, categorias (com faixa de idade) e vacinas.
- **Ajustes:** situação da sincronização, backup e restauração em arquivo.

## Como o offline funciona
- O *service worker* guarda o app no aparelho, então ele abre sem sinal.
- Os dados ficam no IndexedDB do aparelho. No modo nuvem o Firestore mantém uma fila das alterações feitas offline e envia sozinho quando a internet volta. O selo no canto superior mostra: *Sincronizado*, *Enviando…*, *Offline · alterações guardadas* ou *Só neste aparelho*.
- Cada registro recebe um ID único gerado no aparelho, então dois celulares offline nunca colidem.

## Rodar localmente
```bash
npm install
npm run dev      # desenvolvimento
npm run build    # gera a pasta dist/
```
Sem `.env`, o app roda em **modo local** (dados só no aparelho).

## Ligar à nuvem (Firebase, plano grátis)
1. Crie um projeto em https://console.firebase.google.com
2. **Authentication** > Começar > ative **E-mail/senha**.
3. **Firestore Database** > Criar banco (modo produção, região `southamerica-east1`).
4. Configurações do projeto > Seus apps > **Web** > registre o app e copie a configuração para um arquivo `.env` (veja `.env.example`).
5. Edite `firestore.rules` com os e-mails da família.
6. Publique:
```bash
npm install -g firebase-tools
firebase login
firebase use --add            # escolha o projeto
npm run build && firebase deploy --only firestore:rules
```

## Publicação
O site fica em **https://jupiiiiiii.github.io/rebanho-app/**. Cada push no ramo `main` monta o app e atualiza o ramo `gh-pages` (GitHub Pages: Source = Deploy from a branch, `gh-pages` / root).
