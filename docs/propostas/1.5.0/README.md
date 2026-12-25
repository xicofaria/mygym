# Proposta para a 1.5.0: a mesma app, com menos coisas

Estado: **guardada, por aplicar**. São desenhos de 25/12/2026 sobre a 1.1.1; a app ainda não mudou.

Relatório completo, em claro e escuro: [antes-e-depois.html](antes-e-depois.html).
O GitHub mostra só o código: descarrega o ficheiro e abre-o no browser.

![Dez páginas da app, cada uma com o aspeto de hoje à esquerda e o proposto à direita](antes-e-depois.webp)

## De onde vem
Quatro agentes de IA, no papel de especialistas em design e UX de apps de ginásio, percorreram a app no browser, em
tamanho de iPhone. Os quatro avançavam com esta versão, com correções que já estão nos desenhos ou nas regras abaixo.

## Regras
1. **Manter a identidade:** topo, cinco separadores com ícones, Geist, cartões arredondados, roxo `#4f39f6`, verde das séries feitas, amarelo do aquecimento e cartão roxo do fim do treino.
2. **No máximo um botão roxo por ecrã.** O resto é cinzento ou texto roxo.
3. **Uma só forma de lista:** um cartão com linhas divisórias. `⌄` abre ali; `›` abre outra página ou folha.
4. **Cada coisa num só sítio e com um só nome.** «Carga nova» é sempre verde; amarelo é só aquecimento.
5. **Título sem subtítulo.** Nas subpáginas, `‹` substitui o botão «Voltar».

## O que muda
| Página | Mudança |
| --- | --- |
| Início | Um cartão: treino de hoje, semana e comida |
| Registar | Mantém a tabela. − e + só ao tocar num número. «Terminar treino» a cinzento |
| Treinos | Uma linha por treino. O calendário abre em «Ver calendário» |
| Fim do treino | «Partilhar no Instagram» e «Guardar imagem» |
| Rotina e modelos | Duas páginas passam a uma |
| Exercícios | Filtros numa linha e lista num cartão |
| Um exercício | Um gráfico, com o peso máximo |
| Calorias | Cada número uma vez. «Terminei o dia» e «Alterar meta» no fim |
| Relatório | Uma lista. Abre em «Esta semana» a partir do Início |
| Conta | Cada opção abre só ao tocar |

Entrada, criar conta, Corpo e Adicionar comida ficam como estão.

## Comportamento que não se vê nas imagens
- Tocar no número da série abre aquecimento, esforço e «Remover série».
- `⋯` no exercício abre «Trocar», «Remover» e «Marcar todas».
- Abrir um exercício não fecha outro que ainda tenha séries por fazer.
- Com um treino a meio, «Continuar treino» aparece no Início e em Treinos.
- «Terminar treino» pergunta sempre que faltem séries.
- A data, ao lado do título, muda o dia do treino.

## O que se perde
- **Início:** calendário do ano, total de treinos, peso e proteína.
- **Treinos:** filtro por exercício e resumo sem abrir o treino.
- **Um exercício:** gráfico de volume e máximo estimado.
- **Relatório:** calorias e proteína, que continuam em Calorias.

## Ideia rejeitada
Registar uma série por ecrã. Escondia a «Última vez» e os outros exercícios, e três dos quatro especialistas foram contra.

## Antes de aplicar
- Comparar com a versão da app nessa altura: os desenhos partem da 1.1.1.
- Desenhar o que falta: conta vazia, treino a meio, dia de descanso, cardio e peso do corpo.
- Experimentar os toques num iPhone e num Android reais, a 360 px e com texto a 200 %.
- Atualizar os E2E na mesma alteração, porque os textos visíveis fazem parte do contrato de teste.
