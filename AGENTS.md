# Monitor de Preços - Amazon BR

Extensão de navegador (Chrome/Edge, Manifest V3) que monitora preços de produtos da Amazon.com.br e notifica o usuário quando um preço cai.

## O que a extensão faz

- O usuário abre a página de um produto na Amazon.com.br e clica em **Monitorar este produto** no popup.
- Em segundo plano, a extensão busca periodicamente a página de cada produto e lê o preço do HTML.
- Se o preço cair pelo menos R$ 1,00 em relação à verificação anterior, dispara uma notificação do navegador.
- Enquanto o preço estiver pelo menos R$ 1,00 abaixo do preço do cadastro, o produto aparece em destaque no topo do popup (fundo verde e aviso de queda). O usuário pode dispensar o aviso.
- O ícone da extensão mostra um contador com a quantidade de produtos que estão com aviso de queda.
- Cada produto tem seu próprio intervalo de verificação: 15, 30, 45 ou 60 minutos (padrão: 60).

## Decisões de escopo

- **Sem servidor.** Todos os dados ficam em `chrome.storage.local`. Não adicionar backend, conta de usuário nem serviços externos.
- **Sem preço-alvo.** O limite de R$ 1,00 (`MIN_SIGNIFICANT_CHANGE_BRL` em `shared/product.js`) vale para tudo: a notificação ocorre em qualquer queda de pelo menos R$ 1,00 em relação à última verificação; a seta de variação e o destaque no popup aparecem quando o preço está pelo menos R$ 1,00 abaixo do cadastro. Variações menores atualizam o preço exibido, mas não geram aviso. Como R$ 1,00 pode ser uma fração mínima de um produto caro, `formatPercent` usa duas casas decimais abaixo de 1% para nunca exibir "0%".
- **Somente Amazon.com.br** (`www.amazon.com.br`).
- **Sem build e sem dependências em tempo de execução.** JavaScript puro em módulos ES, carregado direto pelo navegador. O `package.json` existe só para ferramentas de desenvolvimento (ESLint, Prettier, Husky e lint-staged): usar apenas `devDependencies` e nunca importar pacotes em `src/`.
- Interface, comentários e mensagens em **português do Brasil**; identificadores de código em inglês. O README tem versões em inglês e em português.

## Estrutura

```
LICENSE                   licença MIT
README.md                 apresentação do projeto em inglês
README.pt-BR.md           versão em português (manter em sincronia com README.md)
package.json              ferramentas de desenvolvimento (não faz parte da extensão)
eslint.config.js          regras do ESLint, incluindo as convenções do projeto
.prettierrc.json          estilo de formatação
.lintstagedrc.json        tarefas executadas nos arquivos do commit
.husky/pre-commit         hook que executa o lint-staged
.github/workflows/linting.yml  CI: ESLint e Prettier em cada pull request
manifest.json
icons/                    ícones da extensão (16, 32, 48, 128 px)
src/
  shared/                 usado pelo popup e pelo segundo plano
    constants.js          intervalos, ProductStatus, MessageType
    amazon.js             ASIN e URLs de produto
    price-parser.js       leitura do preço no HTML (só regex)
    product.js            regras de negócio do produto (funções puras)
    storage.js            único acesso ao chrome.storage.local
    format.js             moeda, percentual, intervalo, tempo decorrido
  background/
    service-worker.js     ponto de entrada: liga eventos do navegador aos módulos
    badge.js              contador sobre o ícone (produtos com queda de preço)
    price-checker.js      busca as páginas e registra os preços
    notifier.js           notificações de queda de preço
  popup/
    popup.html / popup.css
    popup.js              controlador da tela
    active-tab.js         lê o produto da aba ativa
    product-item.js       monta cada item da lista
```

## Como funciona

1. **Cadastro** (`popup/active-tab.js`): o popup injeta uma função na aba ativa com `chrome.scripting.executeScript`, obtém título, imagem e o HTML da página, e extrai o preço com `extractPrice`.
2. **Agendamento** (`background/service-worker.js`): um alarme (`chrome.alarms`) dispara a cada `ALARM_PERIOD_MINUTES` (15 min).
3. **Verificação** (`background/price-checker.js`): a cada disparo, consulta apenas os produtos com intervalo vencido (`isDueForCheck`), com 3 s de espera entre requisições. O botão **Verificar agora** consulta todos.
4. **Registro** (`shared/product.js`): `recordCheckResult` atualiza o produto e retorna `{ from, to }` quando houve queda desde a verificação anterior.
5. **Notificação** (`background/notifier.js`): cria a notificação; o clique abre a página do produto.
6. **Aviso no popup** (`popup/product-item.js`): enquanto `hasPriceDrop` for verdadeiro, o item aparece no topo da lista com fundo verde e um aviso de queda em relação ao cadastro. O destaque não é gravado: é calculado a partir de `initialPrice`, `lastPrice` e `dismissedAtPrice`. Ao dispensar o aviso, `dismissPriceDrop` grava o preço do momento, e o aviso só volta se o preço cair mais R$ 1,00 abaixo dele; quando o preço deixa de estar abaixo do cadastro, `recordCheckResult` esquece o aviso dispensado.
7. **Contador no ícone** (`background/badge.js`): mostra quantos produtos têm `hasPriceDrop`. Não há contador gravado: `refreshDropBadge` recalcula o número a partir dos produtos ao iniciar o navegador e a cada mudança no armazenamento.

### Formato de um produto armazenado

```js
{
  asin, title, image,
  initialPrice,   // preço ao cadastrar
  lastPrice,      // último preço lido
  lowestPrice,    // menor preço já visto
  addedAt, lastChecked,          // timestamps (ms)
  interval,       // minutos: 15 | 30 | 45 | 60
  status,         // ProductStatus: ok | unavailable | blocked | error
  history,        // [{ t, price }], no máximo 100 entradas
  dismissedAtPrice, // opcional: preço quando o usuário dispensou o aviso de queda
}
```

Os produtos ficam na chave `products`, indexados por ASIN. Mudanças nesse formato precisam continuar lendo os dados já gravados pelos usuários. Versões anteriores gravavam `priceDrop`; o campo é ignorado e removido na verificação seguinte.

## Convenções

- **Uma responsabilidade por módulo.** O `service-worker.js` só registra eventos; a lógica fica nos demais módulos.
- **Armazenamento só via `shared/storage.js`.** Nenhum outro módulo chama `chrome.storage` nem conhece as chaves.
- **Regras de negócio em `shared/product.js`**, como funções puras, sem APIs do navegador.
- **`price-parser.js` usa apenas texto e regex**: o service worker não tem `DOMParser`, e o mesmo código precisa rodar no popup e em segundo plano para que os dois leiam o mesmo preço.
- A função `collectPageData` em `active-tab.js` roda dentro da página da Amazon e precisa ser autossuficiente (sem referências ao módulo).
- Usar as constantes de `constants.js` em vez de literais (`ProductStatus.OK`, não `'ok'`).
- Funções pequenas, nomes descritivos, comentários apenas para explicar o porquê.

## Como executar e testar

- **Carregar:** `chrome://extensions` → ativar **Modo do desenvolvedor** → **Carregar sem compactação** → selecionar a pasta do projeto. Após alterar o código, clicar em recarregar na extensão.
- **Lint:** `npm install` (uma vez) e `npm run lint` após cada alteração; `npm run lint:fix` corrige o que for automático. Além de erros comuns, o ESLint impede `chrome.storage` fora de `storage.js`, `chrome.*` e DOM nos demais módulos de `src/shared/` e DOM em `src/background/`.
- **Formatação:** `npm run format` formata o projeto com o Prettier; `npm run format:check` só verifica. O Prettier cuida do estilo e o ESLint, de erros e convenções: não adicionar regras de formatação ao ESLint.
- **Pre-commit:** o Husky (instalado pelo `npm install`) executa o lint-staged, que roda `eslint --fix` e `prettier --write` só nos arquivos preparados para o commit. Correções automáticas entram no commit; erros que não podem ser corrigidos o bloqueiam. Requer Node 22.22.1 ou superior. Não usar `--no-verify`.
- **CI:** o GitHub Actions roda `npm run lint` e `npm run format:check` em cada pull request (Node 22).
- **Lógica pura:** os módulos de `src/shared/` que não usam `chrome.*` (`price-parser.js`, `amazon.js`, `product.js`, `format.js`) podem ser importados e exercitados direto no Node.
- Não há suíte de testes automatizados no repositório. Popup, alarmes e notificações só podem ser validados manualmente no navegador.

## Limitações conhecidas

- A Amazon não tem API pública de preços; a leitura depende do HTML da página e pode quebrar se o layout mudar. Os ajustes ficam em `price-parser.js`.
- A Amazon pode responder com captcha (status `blocked`); o produto é tentado de novo na rodada seguinte.
- O preço lido é o destacado na página, que em muitos produtos é o valor à vista no Pix.
- As verificações só acontecem com o navegador aberto.
