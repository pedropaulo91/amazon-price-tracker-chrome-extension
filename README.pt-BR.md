# Monitor de Preços - Amazon BR

[English](README.md) | **Português**

Extensão para Chrome/Edge que monitora preços de produtos da Amazon.com.br e avisa quando eles caem. Tudo roda no navegador: sem servidor, sem conta e sem dependências.

## Funcionalidades

- Monitore quantos produtos da Amazon.com.br quiser pelo popup da extensão.
- Receba uma notificação do navegador quando o preço cair pelo menos R$ 1,00 desde a verificação anterior.
- Veja em destaque, em uma coluna própria à esquerda do popup, os produtos que estão pelo menos R$ 1,00 abaixo do preço do cadastro, com preço do cadastro, preço atual e percentual. Os produtos com os maiores descontos percentuais aparecem primeiro.
- Pesquise os produtos monitorados pelo nome; a lista é filtrada enquanto você digita, sem diferenciar maiúsculas nem acentos.
- Veja no ícone da extensão quantos produtos estão com queda de preço.
- Escolha o intervalo de verificação de cada produto: 15, 30, 45 ou 60 minutos.
- Compare o preço atual com o preço no cadastro e com o menor preço já visto.

## Instalação

1. Clone ou baixe este repositório.
2. Abra `chrome://extensions` (ou `edge://extensions`).
3. Ative o **Modo do desenvolvedor**.
4. Clique em **Carregar sem compactação** e selecione a pasta do projeto.

## Como usar

1. Abra a página de um produto na Amazon.com.br.
2. Clique no ícone da extensão e em **Monitorar este produto**.
3. Mantenha o navegador aberto. Os preços são verificados em segundo plano ou na hora, com **Verificar agora**.

## Como funciona

```mermaid
flowchart LR
    A[Alarme a cada 15 min] --> B[Seleciona produtos com intervalo vencido]
    B --> C[Busca a página do produto]
    C --> D[Extrai o preço do HTML]
    D --> E[Registra o resultado localmente]
    E --> F{Caiu R$ 1,00+ desde a última verificação?}
    F -- Sim --> G[Notifica]
    E --> I{R$ 1,00+ abaixo do cadastro?}
    I -- Sim --> J[Destaca no popup]
```

### Decisões técnicas

- **Sem servidor.** Produtos e histórico de preços ficam em `chrome.storage.local`.
- **Sem build.** JavaScript puro em módulos ES sobre Manifest V3, carregado direto pelo navegador.
- **Leitura de preço por regex.** Service workers não têm `DOMParser`, então o leitor trabalha com texto puro. O popup e o segundo plano compartilham o mesmo código e leem o mesmo preço.
- **Um alarme, vários intervalos.** Um único alarme de 15 minutos acorda o service worker, que consulta apenas os produtos cujo intervalo já venceu.
- **Requisições espaçadas.** Os produtos são consultados um por vez, com 3 segundos de espera, para evitar rajadas de tráfego.
- **Regras de negócio puras.** Decidir se o preço caiu ou se está na hora de verificar não depende de APIs do navegador, então essa lógica pode rodar direto no Node.
- **Contador derivado.** O número no ícone é recalculado a partir dos produtos, em vez de gravado, e por isso não sai de sincronia.

### Estrutura do projeto

```
src/
  shared/       regras de negócio, armazenamento, leitor de preço, formatação
  background/   service worker, verificação de preços, notificações, contador no ícone
  popup/        interface do usuário
tests/          testes do Vitest, na mesma estrutura de src/
```

Veja o [AGENTS.md](AGENTS.md) para uma descrição detalhada dos módulos e convenções.

## Privacidade

A extensão não tem servidor próprio nem coleta dados de uso. Seus dados ficam no seu navegador, e as requisições vão apenas para a Amazon. As páginas dos produtos são consultadas com os seus cookies da Amazon, como em uma visita normal.

## Limitações conhecidas

- O preço é lido do HTML da página, então uma mudança no layout da Amazon pode quebrar a leitura.
- A Amazon pode responder com um captcha. Nesse caso, o produto é consultado de novo em outra verificação.
- O preço monitorado é o destacado na página, que muitas vezes é o valor à vista no Pix.
- Os preços só são verificados com o navegador aberto.

## Licença

[MIT](LICENSE)
