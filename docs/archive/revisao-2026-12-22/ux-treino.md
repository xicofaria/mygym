# UX do treino: revisão independente (porta 3221)

Telemóvel 390x844 (Playwright, escuro e claro), Chrome a ~1400 px, conta demo e conta vazia.

## Veredicto
A base é boa: registar o plano de hoje sem alterações são 7 toques, o rascunho resiste e os erros dizem o que corrigir. O que falha é mudar o peso (as outras séries ficam com o antigo) e registar a partir de um dia planeado (dois dos três botões não ligam ao plano).

## Toques por tarefa (telemóvel)
| Tarefa | Medido | Nota |
|---|---|---|
| Plano de hoje, 5 exercícios, valores sugeridos | 7 toques, 5 deslocamentos | Início > + Registar > 5x "Marcar todas" > Guardar. Marcando série a série: 21 toques |
| Repetir treino da semana passada (6 exercícios) com peso novo num deles | cerca de 14 toques, peso escrito 4 vezes | Contagem pelos passos, não cronometrada. Com a correção 1: cerca de 11 e peso escrito 1 vez |
| Agachamento há um mês | 3 toques, cerca de 1 deslocamento | Treinos > filtro > exercício. 24/11: 82,5 kg x 6, 6, 4, 3 |
| Trocar um exercício num modelo, mantendo a posição | 12 toques desde o Início, mais escrever | Treinos, Rotina, Modelos, Editar, ✕, Adicionar, pesquisa, escolher, Concluir, 2x subir, Guardar |

## Achados

### 1. Peso novo na série 1 não passa às seguintes. Alta, M
Registar com modelo ou Repetir; escrever 90 na série 1 do agachamento (ou +2,5 kg). As séries 2 a 4 continuam a sugerir 85 e o ✓ grava 85. Visto com 90, 87,5 e 22 kg. `04-a-prop.png`, `14-a-markall.png`.
Porquê: quem sobe a carga e toca em ✓ grava pesos que não levantou, e o histórico e a "Carga nova" ficam errados.
Correção: ao mudar o peso de uma série normal, as normais seguintes ainda por fazer e não editadas passam a sugerir esse peso (a cinzento). Aquecimento e séries feitas não mudam.

### 2. "Marcar todas como feitas" salta a série em que só se escreveu o peso. Alta, P
Escrever 90 na série 1 e tocar em "Marcar todas". Todas ficam verdes menos a 1, e o botão desaparece. Ao guardar: "Faltam as repetições da série 1…". Repetido em dois exercícios e no Chrome. `14-a-markall.png`, `11-b-offline.png`. O ✓ individual e o "+2,5 kg" seguidos de marcar funcionam bem.
Correção: completar o campo vazio com a sugestão, como faz o ✓ individual. O botão só desaparece quando todas estão feitas.

### 3. Num dia planeado há três "Registar" e dois ignoram o plano. Alta, P
Treinos > dia 24 ou 10. "+ Registar" e "Registar treino" (roxos) abrem vazio e sem plano; só o "Registar" cinzento o usa. Guardando pelos roxos, com o mesmo modelo, o dia 10 fica "Não realizado" e os dias 24 e 31 "Planeado", com o treino por baixo. `08-a-verplano.png`, `10-e-missed-after.png`, `10-a-future.png`.
Correção: com um plano por fazer, "+ Registar" abre esse plano (já é assim hoje na página geral) e o cartão "Sem treinos neste dia" não aparece. Num dia sem plano, um só botão "Registar treino".

### 4. Trocar de exercício leva consigo as séries já feitas. Alta, P
1 série de supino feita (65 x 8), mudar a lista para "Prensa de pernas": a série passa a ser de prensa, sem aviso. Repetido com peso morto romeno > extensão de pernas (65 x 11). `11-d-swapdone.png`, `15-swap.png`.
Porquê: máquina ocupada a meio é um caso normal; a série fica no histórico errado.
Correção: se houver séries feitas, perguntar: "Já fizeste 1 série de Supino com barra. O que queres fazer?" com "Manter e juntar Prensa de pernas" e "Era Prensa de pernas (corrigir nome)". Sem séries feitas, trocar logo.

### 5. Aceita treinos no futuro sem avisar. Média, P
Guardados treinos a 24/12 e 31/12 (hoje é 22). Aparecem no topo da lista e contam como treinado. `09-j-future.png`, `10-b-list.png`. O texto do dia até convida: "Podes registar uma sessão nesta data".
Correção: em dias futuros mostrar só "Planear"; no plano futuro trocar "Registar" por "Fazer hoje". No servidor: "Não podes registar um treino num dia que ainda não chegou."

### 6. Dois seletores de exercícios diferentes. Média, M
No treino: pesquisa, resultados e ainda uma lista nativa com 67 exercícios, mais uma lupa. No modelo: painel único com pesquisa, Favoritos, Recentes e Todos. `10-j-search.png`, `09-c-search.png`, `09-c-add.png`.
Correção: usar o painel dos modelos no treino. O nome do exercício passa a texto com um botão "Trocar", sem lista nem lupa. Resolve também trocas acidentais.

### 7. Trocar um exercício num modelo é remover, juntar e subir. Média, P (depois do 6)
O novo vai para o fim. `09-b-removed.png` a `09-f-moved.png`.
Correção: tocar no nome abre o painel e substitui na mesma posição. 12 toques passam a cerca de 8.

### 8. O formulário é longo porque cada exercício repete os mesmos botões. Média, M
5 exercícios = 3532 px, 4,2 ecrãs. Cada bloco tem 4 botões de ajuste + "Marcar todas" + "Adicionar série", cerca de 180 px. `02-plan-full.png`.
Correção: mostrar "Ajustar" só no exercício em uso; recolher um exercício completo a uma linha ("Agachamento com barra · 4 séries feitas"), que reabre ao toque.

### 9. A regra mais importante está no fim da página. Média, P
"Só fica guardado o que escreves ou marcas com ✓" aparece depois do último exercício. O ✓ por fazer já parece um visto. `02-plan.png`, `02-plan-full.png`.
Correção: pôr no topo, por baixo da data: "Os valores a cinzento são da última vez. Toca em ✓ quando fizeres a série." Por fazer = quadrado vazio; feito = verde com ✓.

### 10. Mudar de modelo a meio esconde o treino em curso. Média, P
Com 2 séries feitas, tocar em "Superior B" troca tudo sem uma palavra. O trabalho não se perde (volta ao tocar em "Inferior A"), mas parece perdido. `03-e-switch.png`, `04-b-back.png`.
Correção: depois da primeira série feita, esconder os modelos. Ficam só antes de começar.

### 11. "sobram 3" ao lado de uma série não se percebe. Média, P
Em Editar treino, o "⋯" é substituído por "sobram 3" ou "sobra 1", sem unidade, e deixa de parecer um botão. `06-d-edit.png`. A pergunta no menu está clara. `10-f-rir.png`.
Correção: manter sempre "⋯" e escrever por baixo da série "Ainda conseguias mais 3 repetições".

### 12. Plano só com grupos musculares abre um formulário vazio. Média, P
Sexta 25 > Registar: não diz "Pernas · Lombar · Abdominais" em lado nenhum. `11-f-friday.png`. "Repetir treino" também não diz qual treino. `06-b-repeat.png`.
Correção: subtítulo "Plano: Pernas · Lombar · Abdominais" e "A partir de Superior B, 17/12".

### 13. Temporizador de descanso em "Editar treino". Baixa, P
Corrigir um treino de há dias não tem descanso. `06-d-edit.png`. O mesmo ao registar um dia passado (não arranca, mas está lá). `10-d.png`.
Correção: mostrar só quando a data é hoje.

### 14. Modelos só se encontram por dentro de Rotina ou de Registar. Baixa, P
Em Treinos não há "Modelos". `01-list.png`.
Correção: em Treinos, trocar "Rotina" por "Rotina e modelos"; a página Rotina já tem o botão.

### 15. Rascunho: texto técnico e repetido. Baixa, P
"Rascunho neste dispositivo. Ainda não está guardado no servidor." + "Guardado localmente em…". `04-d-list.png`.
Correção: título "Treino a meio", texto "Começado hoje, 15:41. Só está neste telemóvel até o guardares.", botão "Continuar treino" (no computador, "neste computador").

## Funciona bem, não mexer
- Filtro por exercício: mostra logo as séries de cada dia.
- Lista por mês, 10 de cada vez, com "Mostrar mais treinos".
- "Última vez (15/12): …" junto às séries e valores sugeridos.
- Rascunho recuperado após sair, recarregar e mudar de modelo; sem rede, o treino fica guardado e a mensagem di-lo.
- Erros junto ao campo, com foco e linguagem simples. "N séries por fazer não ficam guardadas".
- Passadeira com duração e distância, prancha em segundos, elevações com peso extra. Nenhuma repetição no cardio.
- Temporizador com nome, arranque automático e verde no fim.
- Editor de modelos: ordem, aviso ao sair sem guardar, texto da eliminação.
- Conta vazia e tema claro: legíveis e com um próximo passo claro.

## Não testado / limites
- Reconhecimento por fotografia (desligado), som ou vibração do temporizador, teclado real de iPhone/Android, uso com uma mão em aparelho real.
- As perguntas de confirmação são janelas nativas: li o texto em Playwright, não as abri no Chrome.
- Eliminar treino e modelo: vi a confirmação e cancelei; não confirmei a eliminação. Também não guardei uma edição de treino nem a troca no modelo.
- Suspeita, não confirmada: "Hoje" chama ao plano "Pernas · Glúteos · Gémeos" e a Rotina "Inferior A". Depois de "Planear" passou a mostrar o nome do modelo, por isso pode ser só dos dados de demonstração.
- Os dados da 3221 ficaram com treinos de teste a 10, 22, 24 e 31/12 e um rascunho no Chrome dessa porta.
