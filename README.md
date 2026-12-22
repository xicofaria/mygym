# Gym Tracker

App para telemóvel (PWA) para registar treinos, medidas corporais e calorias.
Interface em português; pesos em kg, medidas em cm, alimentos em g/ml.

Cada conta só vê os seus dados. O catálogo base de exercícios é comum a todos;
os exercícios que crias são só teus.

## O que faz

- **Treinos:** registar, editar e repetir sessões, usar modelos e ver a última
  prestação de cada exercício. Pesos com decimais (`2,8` ou `2.8`).
- **Planeamento:** calendário, planos por dia e rotina semanal com modelos ou
  grupos musculares.
- **Exercícios:** pesquisa, filtros por grupo muscular, favoritos, histórico, volume e máximo estimado para 1 repetição.
- **Corpo:** peso com tendência de 7 dias, gordura corporal, IMC e perímetros, com gráficos.
- **Calorias:** diário, metas, produtos próprios e pesquisa no Open Food Facts.
- **IA (opcional):** identifica máquinas e alimentos por fotografia. O resultado
  é sempre revisto pela pessoa antes de ser guardado.
- **Relatórios:** resumo semanal na app e, se quiseres, por email.
- **Offline:** os rascunhos de treinos e medidas ficam guardados no dispositivo
  até serem enviados.

Feito com Next.js 16, React 19, Tailwind 4, Drizzle e SQLite (Turso em produção).

## Começar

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

## Mais documentação

- [Arquitetura](docs/ARCHITECTURE.md) e [regras do domínio](docs/DOMAIN_RULES.md)
- [Calorias](docs/CALORIES.md) e [IA por fotografia](docs/AI_RECOGNITION.md)
- [Testes](docs/TESTING.md), [contribuir](CONTRIBUTING.md) e [segurança](SECURITY.md)
- [Entrega e recuperação](docs/DEVSECOPS.md) e [versões](CHANGELOG.md)
- [Próximos passos](docs/PROXIMOS_PASSOS.md)
- [Instruções para agentes](AGENTS.md)
