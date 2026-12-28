# Gym Tracker

[![CI](https://github.com/xicofaria/mygym/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/xicofaria/mygym/actions/workflows/ci.yml)
[![Versão](https://img.shields.io/github/v/release/xicofaria/mygym?label=vers%C3%A3o)](https://github.com/xicofaria/mygym/releases)

Treinos e nutrição numa só app, feita para usar no telemóvel, entre séries.
Fotografa uma máquina do ginásio e a IA diz-te que exercício é; fotografa um
alimento e ela preenche os valores nutricionais. No fim, carrega em
«Terminar treino» e partilha o que levantaste. Tudo em português de Portugal.

**[Abrir a app](https://mygym-tan.vercel.app)** · [O que há de novo](CHANGELOG.md) · [Próximos passos](docs/PROXIMOS_PASSOS.md)

| Início | Registar treino | Fim do treino | Treinos | Corpo |
| --- | --- | --- | --- | --- |
| <img src="docs/images/inicio.png" width="200" alt="Início com o treino e as calorias de hoje, a semana e o peso"> | <img src="docs/images/treino.png" width="200" alt="Registo de um treino com séries de aquecimento e os valores da última vez"> | <img src="docs/images/treinei.png" width="200" alt="Cartão do fim do treino: o equivalente a 2 elefantes asiáticos, com o botão para partilhar no Instagram"> | <img src="docs/images/treinos.png" width="200" alt="Lista de treinos com calendário e aviso de carga nova"> | <img src="docs/images/corpo.png" width="200" alt="Peso, média de 7 dias, IMC e tendência do peso"> |

Os dados das imagens são inventados.

## Fim do treino

O botão «Terminar treino» guarda o treino e conta-o de forma divertida: levantaste o
equivalente a um elefante, a um carro ou a várias outras coisas. Em treinos sem
pesos, conta o cardio, as repetições ou o tempo.

O botão de partilha abre a folha do telemóvel com uma imagem, para o Instagram, o
WhatsApp ou outra app. Onde o browser não o permite, como em muitos computadores,
guarda a imagem e abre o Instagram para a escolheres. A imagem não leva o teu nome,
o teu peso nem as tuas notas. Nos treinos antigos, o mesmo está em «Partilhar».

## Inteligência artificial

**Máquinas do ginásio.** Não sabes o nome da máquina? Tira-lhe uma fotografia ao
registar o treino. A IA sugere até três exercícios do teu catálogo e tu escolhes.
Se não existir nenhum, propõe um novo, já com nome, grupo muscular e equipamento.

**Alimentos.** Fotografa o rótulo, a embalagem ou o prato. A IA preenche calorias,
proteína, hidratos, gorduras, açúcares, fibra e sal, e procura o produto no Open
Food Facts. Podes pedir só o que está escrito no rótulo ou aceitar estimativas,
que ficam sempre assinaladas.

| Fotografas a máquina | Fotografas a comida | Confirmas os valores |
| --- | --- | --- |
| <img src="docs/images/ia-maquina.jpg" width="240" alt="Fotografia de uma máquina de ginásio e a sugestão da IA: Puxada à frente, mais provável"> | <img src="docs/images/ia-alimento.jpg" width="240" alt="Fotografia de frango grelhado com arroz pronta a analisar"> | <img src="docs/images/ia-valores.jpg" width="240" alt="Valores nutricionais por 100 g preenchidos pela IA e marcados como estimativa"> |

As respostas das imagens são reais, dadas pela IA a estas fotografias.

**Tu decides.** Nada é guardado sem a tua confirmação, a IA nunca sugere cargas e
a app diz-te para que fornecedor segue a fotografia. As respostas podem falhar,
sobretudo nas estimativas a partir de um prato. É opcional: sem IA, preenches à mão.

Mais pormenores: [máquinas](docs/AI_RECOGNITION.md) e [alimentos](docs/CALORIES.md#fotografia-e-ia).

## Nutrição

- **Alimentos comuns:** mais de 800 alimentos com a porção habitual, sem criar o produto.
- **Diário por refeição**, com calorias, proteína, hidratos e gorduras do dia.
- **Metas** de energia e de proteína, em gramas ou por quilo de peso. Abaixo de
  1200 kcal a app pede confirmação; o mínimo é 800 kcal.
- **Registo rápido:** os alimentos frequentes entram num toque, com «Anular».
- **Produtos:** os teus, ou do Open Food Facts por nome e código de barras.
- **Evolução** por semana e mês, com a média dos dias terminados.
- **Nutricionista IA:** dizes se queres perder peso, ganhar músculo ou ganhar peso, e a
  tua meta. A app calcula as calorias, a proteína, os hidratos e as gorduras por dia; as
  calorias e a proteína só passam a ser a tua meta se aceitares. Depois podes fazer perguntas ou pedir a revisão dos últimos 14 dias.
- **Plano alimentar:** a IA escolhe um dia de refeições à medida da meta, sem os alimentos a
  que és alérgico ou que não queres. Se disseres quando costumas treinar, mostra o que comer
  antes e depois. Trocas alimentos e mudas quantidades à mão, ou pedes a mudança por
  palavras. O Início mostra a próxima refeição.
  Registas cada refeição no diário num toque; se comeste outra coisa, o plano de
  hoje conta com isso.

O plano é uma estimativa para adultos saudáveis, calculada por
[regras documentadas](docs/NUTRITION_PLAN.md) que nenhum nutricionista validou. A IA
explica, não altera a meta, e não substitui um profissional de saúde.

## Treino e corpo

- **Treinos:** sugere os valores da última vez (ou da última semana normal),
  separa aquecimentos, conta o descanso, assinala cargas novas e pergunta antes
  de gravar um peso improvável. A passadeira regista minutos e quilómetros; a
  prancha, segundos.
- **Rotina:** um modelo por dia da semana e planos de 4, 8 ou 12 semanas no
  calendário. «Fazer hoje» recupera um dia falhado.
- **Exercícios:** catálogo em português, explicado, com pesquisa, filtros por
  grupo muscular, histórico e máximo estimado para 1 repetição. Podes criar os teus.
- **Corpo:** tendência do peso, gordura corporal, IMC e perímetros, com medições
  que podes corrigir.
- **Relatório semanal:** treinos, séries por músculo, alimentação e corpo, na app
  e, se quiseres, por email.
- **Pouca rede:** os rascunhos de treinos e medidas ficam no telemóvel até os guardares.

Cada conta só vê os seus dados.

### Instalar no telemóvel

Abre a app no browser e escolhe «Adicionar ao ecrã principal» no menu de partilha
(iPhone) ou no menu do Chrome (Android).

## Tecnologia

Next.js 16, React 19, Tailwind 4, Drizzle e SQLite. Em produção, Vercel e Turso.
A estrutura do código está explicada na [arquitetura](docs/ARCHITECTURE.md).

## Correr no teu computador

Precisas de Node.js 22.

```bash
npm ci
cp .env.example .env.local
```

No `.env.local`, define um `SESSION_SECRET` com pelo menos 32 caracteres:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Depois cria a base local e arranca a app:

```bash
npm run db:migrate
npm run dev
```

Abre `http://localhost:3000` e cria uma conta em `/registo`.

Para ter já duas contas de teste, preenche `SEED_USER1_*` e `SEED_USER2_*` no
`.env.local` e corre `npm run db:seed`.

## Configuração opcional

Todas as variáveis estão em [.env.example](.env.example). Os segredos ficam no
`.env.local` ou na Vercel, nunca no repositório.

**IA.** Usa o OpenRouter com o modelo DeepSeek V4.1 Flash:

```dotenv
AI_PROVIDER="openrouter"
OPENROUTER_API_KEY="..."
AI_DAILY_LIMIT="20"
```

O pedido vai para o fornecedor mais barato e nunca paga mais de 0,07 USD
(entrada) / 0,30 USD (saída) por milhão de tokens. Se nenhum fornecedor couber
nesse limite, a análise falha e podes preencher à mão. `AI_DAILY_LIMIT` limita
as tentativas por conta e por dia. Detalhes no [guia de IA](docs/AI_RECOGNITION.md).

**Email.** Define `RESEND_API_KEY`, `EMAIL_FROM` e `APP_URL`, as três juntas.
Ativa a verificação de conta, a recuperação de palavra-passe e o relatório
semanal (este precisa também de `CRON_SECRET`).

## Comandos

| Comando | Para quê |
| --- | --- |
| `npm run dev` | Arrancar em desenvolvimento |
| `npm run check` | Lint, tipos, testes unitários e build (correr antes de cada commit) |
| `npm run test:e2e` | Testes no browser (primeiro: `npx playwright install chromium`) |
| `npm run db:migrate` | Aplicar migrações |
| `npm run db:generate` | Criar uma migração depois de mudar o schema |
| `npm run db:reset` | Apagar e recriar a base local |

Os testes E2E usam uma base própria (`e2e.db`) e nunca chamam a IA real.

## Produção

A app está na Vercel com base de dados Turso. Na Vercel define `DATABASE_URL`,
`DATABASE_AUTH_TOKEN`, `SESSION_SECRET` e, se usares, as variáveis de IA e email.
As migrações correm sozinhas no build de produção, por isso um build local com
as credenciais e marcadores da Vercel altera a base real.

As migrações em `drizzle/` nunca se editam. Não uses `db:push` em bases com dados
reais. Antes de mexer em dados de produção, lê [backup e restauro](docs/BACKUP_RESTORE.md).

## Contribuir

Cada alteração entra por PR e só é integrada com os testes a passar. Começa por
[CONTRIBUTING.md](CONTRIBUTING.md), que explica também como lançar uma versão.
Para comunicar uma falha de segurança, segue o [SECURITY.md](SECURITY.md).
As fontes de terceiros usadas na app estão em [CREDITOS.txt](CREDITOS.txt).

## Mais documentação

| Tema | Documento |
| --- | --- |
| Código e regras | [Arquitetura](docs/ARCHITECTURE.md), [regras do domínio](docs/DOMAIN_RULES.md) |
| Funcionalidades | [Calorias](docs/CALORIES.md), [IA por fotografia](docs/AI_RECOGNITION.md) |
| Qualidade e entrega | [Testes](docs/TESTING.md), [CI e entrega](docs/DEVSECOPS.md), [backups](docs/BACKUP_RESTORE.md) |
| Futuro | [Próximos passos](docs/PROXIMOS_PASSOS.md), [melhorias técnicas](docs/IMPROVEMENTS.md) |
| Agentes de código | [AGENTS.md](AGENTS.md) |
