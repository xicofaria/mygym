# Instruções para agentes

## Execução e autonomia

- Concluir o pedido, incluindo implementação, documentação e validação aplicável.
  Resolver escolhas locais reversíveis com base no contexto e explicitar suposições relevantes.
- Pedir esclarecimentos quando faltar uma decisão que altere materialmente o resultado;
  continuar entretanto o trabalho independente já autorizado.
- Reutilizar autorizações da conversa. Para ações destrutivas, publicação ou alterações
  em produção sem autorização, preparar primeiro um resultado concreto para revisão.
- Respeitar instruções de sistema e do ambiente; pedidos explícitos do utilizador
  prevalecem sobre orientações de skills. Se uma skill bloquear o trabalho, identificar
  o ficheiro e a regra exata, distinguindo a regra da sua interpretação.
- Usar subagentes apenas quando pedidos pelo utilizador; atribuir tarefas independentes
  e delimitadas, com posse exclusiva dos ficheiros de cada um e revisão final própria.
  Um só agente corre os E2E de cada vez: partilham porta e base de dados.
- Comunicar em português europeu, de forma breve: resultado, validação e limitações.
  Preservar trabalho existente do utilizador e manter o objetivo ao receber correções.

## Regras gerais do projeto

- PWA para telemóvel: Next.js 16 App Router, React 19, Tailwind 4, Drizzle e libSQL.
  Texto da interface em pt-PT; pesos/medidas em kg/cm, alimentação em g/ml e kcal.
- Antes de escrever código, ler o guia relevante em `node_modules/next/dist/docs/`.
  Esta versão tem alterações incompatíveis; respeitar os avisos de descontinuação.
- Tratar Server Actions e API routes como entradas não fiáveis: validar dados,
  autenticar operações privadas, autorizar propriedade e minimizar os valores devolvidos.
  O layout protegido não protege Route Handlers. Fluxos públicos de autenticação
  validam entradas e aplicam as respetivas proteções sem exigir uma sessão prévia.
- Cada conta lê e altera os seus dados, identificada pela sessão. `?user=` é ignorado;
  não existe seletor de parceiro. Exercícios base/legados são comuns e só de leitura;
  novos exercícios (manuais ou IA) são privados. Filtrar catálogo, IA, favoritos,
  detalhes e IDs usados em treinos/modelos por base ou dono da sessão. Favoritos,
  quotas de IA, treinos, planos, rotinas, modelos, medidas e calorias são privados.
- Leituras nos módulos `src/lib/*-queries.ts` da área (`workout-queries.ts`, `calorie-queries.ts`, …);
  escritas nos `actions.ts` da funcionalidade. Usar transações nas escritas em vários passos.
- Datas de calendário representam meia-noite UTC; calcular o dia civil atual com
  os helpers Europe/Lisbon em `src/lib/format.ts`.
- Migrações publicadas em `drizzle/` são imutáveis e autoritativas.
  Não usar `db:push` em dados persistentes.
- Nunca versionar `.env`, bases SQLite, tokens ou credenciais reais. Manter workflows
  com permissões mínimas e actions externas fixadas a SHAs de commits.

## Convenções de código

- Identificadores e comentários em inglês; interface e guias de produto em pt-PT;
  contratos em [DOMAIN_RULES](docs/DOMAIN_RULES.md) e [TESTING](docs/TESTING.md) em inglês.
- Comentar o porquê, nunca o quê: a restrição escondida, o incidente que originou
  a solução alternativa, o que surpreenderia quem lê. Se o nome já explica, não comentar.
- Chamar Server Actions a partir do cliente só através de `useAction` ou, em
  formulários que enviam `FormData`, `useFormAction` (`src/lib/use-action.ts`). `redirect()` lança uma exceção: apanhá-la sem
  `unstable_rethrow` transforma uma navegação num falso erro de rede, como já
  aconteceu neste repositório.
- Reconhecimento por fotografia: o transporte para os fornecedores é partilhado em
  `src/lib/vision-request.ts`. Uma área nova fornece schema, instruções, partes da
  mensagem e mensagens de erro próprias, nunca código de transporte novo.
- Uma responsabilidade por ficheiro. Dividir um componente que acumule estado de
  áreas diferentes ou cujas secções se leiam de forma independente; o estado que
  atravessa áreas vive num `useReducer` único, não em dezenas de `useState`.
  O tamanho é sintoma, não regra: um formulário cujos campos são uma só unidade
  pode ficar longo, porque parti-lo só faria passar uma dúzia de setters por props,
  trocando tamanho por acoplamento.
- Validar com zod na fronteira. Separar o contrato de entrada do formato canónico
  guardado e normalizar uma só vez, no servidor.
- Extrair apenas perante duplicação real em dois ou mais sítios. Não criar abstrações
  por antecipação, nem compatibilidade retroativa para casos que não existem.
- Strings visíveis fazem parte do contrato de teste: os E2E afirmam texto, papéis e
  `aria-label` exatos. Alterar uma string implica atualizar os testes na mesma alteração.

## Consultar conforme a tarefa

Ler apenas as referências aplicáveis; os contratos da área alterada são obrigatórios.

| Área | Referência |
| --- | --- |
| Estrutura, contas, calendário, rotinas, UI | [Arquitetura](docs/ARCHITECTURE.md) |
| Treinos, decimais, séries, rascunhos, temporizador | [Contratos: Workout input](docs/DOMAIN_RULES.md#workout-input) |
| Fotografias de máquinas, fornecedores, limites e privacidade | [Contratos: Machine photo recognition](docs/DOMAIN_RULES.md#machine-photo-recognition) e [guia de IA](docs/AI_RECOGNITION.md) |
| Calorias, snapshots, conversões, fotografias e Open Food Facts | [Contratos: Calorie tracker](docs/DOMAIN_RULES.md#calorie-tracker) e [guia de calorias](docs/CALORIES.md) |
| Testes, migrações e dependências | [Regras de validação](docs/TESTING.md) |
| Entrega, segurança e recuperação | [DevSecOps](docs/DEVSECOPS.md), [segurança](SECURITY.md), [backups](docs/BACKUP_RESTORE.md) |

## Validação e entrega

- Executar `npm run check` para alterações de código e antes de commits.
  Executar `npm run test:e2e` ao alterar autenticação, treinos ou fluxos de calorias.
- E2E usa `e2e.db` descartável, sem credenciais de produção nem chaves de IA faturáveis.
  Um teste que suje a conta partilhada limpa o que criou, mesmo ao falhar a meio.
- Para documentação, verificar links, comandos e `git diff --check`.
  Não criar testes redundantes; repetir verificações só se novas evidências o justificarem.
- Atualizar README, arquitetura e guias afetados quando o comportamento mudar.
  Relatar o que foi validado e qualquer bloqueio real, sem apresentar mocks como prova real.
- Testes com respostas simuladas não demonstram o comportamento do modelo real;
  quando houver teste real autorizado, registar data, modelo, amostra e limites.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
