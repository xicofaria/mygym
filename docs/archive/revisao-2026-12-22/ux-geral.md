# UX geral: revisão visual e de informação (N=2, porta 3222), 22/12/2026

Desktop visto no Chrome real (1396 px, escuro) e em Playwright a 1400 px; telemóvel 390x844 escuro e claro.

## Veredicto
Visual sóbrio, legível e coerente nas cores; o registo de comida por um toque e as mensagens são bons.
O ponto fraco é a estrutura: listas sem fim ou com botões repetidos (Corpo, Calorias) e uma largura de página que muda de separador para separador no computador. Página mais fraca: **Corpo**.

## Achados
1. **Alta · Corpo · tocar numa medida parece não fazer nada.** Tocar em "Cintura": a página salta para o topo (scroll 582 -> 0 no telemóvel, 598 -> 0 no Chrome) e o gráfico abre cerca de 1370 px mais abaixo. A nota diz "Toca numa medida para veres o gráfico completo." `j3.png`, `j2c.png`. Correção: abrir o gráfico no próprio sítio, sem mexer no scroll. Esforço P.
2. **Alta · Corpo · histórico sem fim.** 63 linhas de 65 px, página com 5700 px (6079 com mais registos). É o mesmo defeito que o dono criticou nos treinos. Quase tudo são "—": 7 colunas de medidas para pesagens só de peso. Tabela de ~800 px em 543 px (computador) ou 356 px (telemóvel); o caixote de eliminar fica escondido à direita. `m-dark-body.png`, `h4.png`. Correção: últimas 7, agrupadas por mês, só os valores existentes; botão "Mostrar mais medições". Esforço M.
3. **Alta · Corpo · não se corrige uma medição.** Só há "Eliminar". Guardar outro peso no mesmo dia cria segunda linha com a mesma data, sem aviso (repetido 2 vezes; 3 linhas de 22/12). Correção: tocar na linha abre "Editar medição"; se já houver uma nesse dia: "Já tens uma medição de 22/12. Queres alterá-la?" com "Alterar" e "Guardar outra". Esforço M.
4. **Média · Todas, computador · a largura muda.** Treinos e Exercícios têm 896 px, as outras 576 px; título e botão da conta saltam 160 px ao mudar de separador, mas a barra de baixo não. Nas estreitas, 60 % da janela fica vazia e a página fica longa. Correção: moldura única de 896 px; duas colunas em Início, Corpo e Calorias acima de 1024 px; formulários podem ficar a 576 px dentro dela. Esforço M.
5. **Média · Calorias, Diário · botões a mais.** Cada alimento ocupa cerca de 141-157 px com "Valores nutricionais", "Editar consumo" e "Eliminar consumo"; 6 alimentos = 12 botões e página de 1900 px. `m-dark-calories.png`. Correção: linha de ~56 px (nome, quantidade, kcal), toda tocável; abre "Editar consumo", que já existe, com os nutrientes e "Eliminar". Esforço M.
6. **Média · Calorias, Produtos · o mesmo, três vezes.** 17 produtos x 3 botões = 51 botões, 2900 px; a procura por código de barras fica no fim. `c-prod.png`. Correção: linha tocável com "Editar" e "Arquivar" lá dentro; "Código de barras" ao lado de "+ Novo produto"; "Consumir" -> "Adicionar ao diário". Esforço M.
7. **Média · Calorias · estado do dia em cinco textos.** "Por completar", "Registo do dia em aberto", "Concluir registo do dia", parágrafo de três frases e, depois, "Abaixo do intervalo". Correção: um botão "Terminei o dia" e uma linha: "Só os dias terminados contam para as médias." Depois: "Dia terminado · Reabrir". Trocar "intervalo ±8 %" por "Meta: 1 978 a 2 322 kcal". Esforço P.
8. **Média · Treinos · dois botões iguais.** "+ Registar" e "Registar" (cartão Hoje) têm exatamente o mesmo destino quando há treino planeado. O dono já se queixou disto. Correção: com plano, manter só o do cartão, "Começar treino", como principal, e no topo "Outro treino" (vazio). Esforço P.
9. **Média · Datas · formato americano.** Os campos de data mostram 12/22/2026 no Chrome do dono (idioma en-PT); o resto da app mostra 22/12/2026. Em 05/12 engana. Correção: mostrar texto próprio "Hoje, ter 22 dez" por cima do campo nativo, como já faz Registar treino. Esforço P/M.
10. **Média · Texto a 200 % no telemóvel.** O separador Calorias fica cortado na barra; no Início "+ Adicionar comida" sai do ecrã (487 px em 390); Exercícios chega a 615 px; a data do diário mostra só "1"; dias do calendário sobrepostos. `S11.png`. Testado duplicando o tamanho base da letra, não num telemóvel real. Correção: barra só com ícones quando não cabe, `flex-wrap` nos cabeçalhos, data em linha própria. Esforço M.
11. **Média · Novo exercício · erro em inglês.** Sem nome aparece "Please fill out this field." (confirmado no Chrome do dono); o registo de conta tem erros próprios em português. `i3.png`. Correção: "Escreve o nome do exercício." por baixo do campo. Esforço P.
12. **Média · Início · longo e repetido.** 2300 px: o gráfico do peso repete Corpo e os treinos recentes listam todas as séries. "+ Registar" não diz o quê e concorre com "+ Adicionar comida". O treino planeado de hoje não aparece em "Hoje". Correção: "Hoje" com treino e comida; treinos recentes numa linha cada, como em Treinos; tirar o gráfico; "+ Registar treino". Esforço M.
13. **Baixa · Corpo · formulário vazio fala de rascunhos.** Sem nada escrito já aparecem "Voltar — manter rascunho" e "Descartar alterações". `k4.png`. Correção: vazio = só "Guardar" e "Cancelar"; com texto = "Guardar" e "Descartar", guardando o rascunho em silêncio. Esforço P.
14. **Baixa · Consistência.** Título com 18 px (Conta), 20 px (maioria) e 24 px (Calorias); cinco estilos para escolher uma opção (sublinhado, segmentado cinzento, pastilhas, quadrados claros, três botões cheios); o separador "Início" chama-se "O teu progresso". Na Conta, três botões principais cheios. Correção: H1 20 px, um só seletor segmentado para períodos, "Início"; na Conta, botões secundários. Esforço P/M.
15. **Baixa · Letra minúscula.** Variações na tabela de Corpo a 10 px e dias do calendário do Início a 9 px; os quadrados do calendário têm 12x12 px para tocar. Correção: mínimo 12 px; tocar na semana em vez do dia. Esforço P.

## Página mais fraca: Corpo (só esta)
Telemóvel:
```
Corpo                       [+ Medição]
-----------------------------------------
Peso          81,5 kg
Média 7 dias  81,7 kg   -0,3 kg na semana
[ 30 dias | 3 meses | 1 ano | Tudo ]
[ gráfico do peso                        ]
-----------------------------------------
Medidas               desde 29/09
Cintura     88,5 cm   ▼ 5,5   ~~~~     v
  [ gráfico abre aqui ao tocar ]
Peito       103 cm    ▲ 1     ~~~~     >
Braço       36,5 cm   ▲ 1,5   ~~~~     >
Coxa        59 cm     ▲ 1     ~~~~     >
Anca        99 cm     ▼ 2     ~~~~     >
Gordura     19,1 %    ▼ 3,4   ~~~~     >
-----------------------------------------
Histórico · dezembro
ter 22   81,5 kg · cintura 88,5 · +5   >
seg 21   81,4 kg                       >
... 7 linhas
[ Mostrar mais medições ]
```
Tocar numa linha do histórico: "Editar medição" (Guardar, Eliminar).
Computador (896 px): peso e gráfico à esquerda; medidas à direita; histórico por baixo.
Sai: cartão "Medições 63", cartão IMC (passa a texto pequeno junto do peso), tabela de 8 colunas.

## O que funciona e não deve ser mexido
- Frequentes: um toque regista, com "Anular". Aviso ao concluir um dia com poucas calorias.
- Lista de Treinos compacta com "Mostrar mais treinos": é o modelo para Corpo.
- Exercícios: pesquisa, "Última vez", "+ Criar «xyzzy»", "Bons para começar".
- Passadeira em minutos e km, sem repetições. "Como registas?" com exemplos.
- Contraste: nenhum texto abaixo de 4,5:1 nas 8 páginas medidas, escuro e claro. Foco do teclado visível. Botões principais de 44 px.
- Login, registo e erros do registo; estados vazios com ação clara; Relatório semanal.

## Não testado
Reconhecimento por fotografia, consulta real de código de barras, email de recuperação (sem envio: botão "Indisponível sem envio de email"), repor palavra-passe com link, eliminar conta, telemóvel físico, leitor de ecrã. Nota: gráficos em capturas rápidas aparecem sem linha por causa da animação; não é defeito.
Alterações na cópia 3222: uma banana registada, um consumo eliminado, duas pesagens extra em 22/12.
