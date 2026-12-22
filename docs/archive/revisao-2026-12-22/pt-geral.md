# PT de principiantes e perda de peso (pt-geral)

Ambiente: http://127.0.0.1:3224. Conta vazia em 390x844 (Playwright, escuro); conta com 10 semanas no Chrome (escuro, ~1400 px) e em 390x844 claro. Capturas em `pt-geral/`.

## Veredicto
Registar cardio e máquinas é simples e as contas estão certas. O maior risco está na alimentação: aceita metas perigosas sem avisar, não ajuda a escolher uma meta e obriga a criar cada alimento comum do zero. Na perda de peso, pinta de laranja medidas que descem como esperado.

## O dia um, sem ajuda
| Tarefa | Conseguiu? |
|---|---|
| Pesar-se | Sim, no próprio Início |
| Passadeira 20 min + prensa 2x12 | Sim, se souber os nomes |
| Caminhada na rua | Só criando um exercício próprio |
| Escolher exercícios | Com dificuldade: 66 nomes sem descrição |
| Meta de proteína | Sim, a app calcula-a |
| Meta de calorias | Não, sem ajuda de fora |
| Dia de comida portuguesa | Só com uma tabela nutricional ao lado (8 produtos criados à mão) |

## Achados
1. **Alta, P. Calorias > Definir meta.** 200, 500, 800 e 1000 kcal são guardadas só com "Meta guardada."; o mínimo aceite é 100. Com meta de 500, um dia de 1326 kcal aparece "Acima do intervalo", ou seja, a app reforça a restrição. (22-goal-200.png, 22-goal-500.png, 35-goal500.png)
   Correção: abaixo de 1200 kcal, pedir confirmação: "Esta meta é muito baixa para a maioria dos adultos. Metas assim só com acompanhamento de um médico ou nutricionista." Botões "Rever meta" / "Guardar mesmo assim". Subir o mínimo absoluto para 800. Os limites são uma proposta de produto, a confirmar pelo dono.
2. **Alta, G (M para uma lista curta). Calorias > Adicionar comida.** Conta nova: "Ainda não tens produtos". Arroz, pão, sopa, frango, maçã não existem; pesquisar "arroz" não dá nada. Sem rótulo, o principiante não sabe os valores. (24-add.png, 25-create-food.png, 31-search-arroz.png)
   Correção: lista base só de leitura com 60-100 alimentos portugueses comuns, com porção habitual, a partir de uma tabela oficial de composição (ex.: INSA, verificar licença). É a única adição grande que recomendo.
3. **Alta, P. Corpo > Medidas.** Coxa, braço e peito a descer aparecem a laranja (aviso) e a subir a verde. Em quem perde peso, descer é normal. (44-measures-loss.png)
   Correção: cor neutra em todas exceto cintura e gordura corporal, como já se faz no peso e na anca.
4. **Alta, P. Criar produto.** Escrever kJ no campo kcal passa: iogurte com P4 H5 G1,6 (cerca de 50 kcal) guardado com 250 kcal, e leite com 197. O dia ficou com 313 kcal num iogurte em vez de cerca de 63. Só acima de 1000 é recusado. (29-logged.png)
   Correção: comparar com 4xP + 4xH + 9xG; se diferir muito (ex.: mais de 30 % e 40 kcal), avisar sem bloquear, por causa do álcool, da fibra e dos polióis: "As calorias não batem com os macros (dão cerca de 50 kcal). Copiaste os kJ?"
5. **Média, M. Definir meta.** O campo só diz "Definida por ti"; o cartão inicial diz "que és tu a definir". Não há ponto de partida. (21-goal.png)
   Correção mínima: "Não sabes que número pôr? Regista uma semana normal sem meta e usa a média como ponto de partida." Já serve com o que existe, sem fórmulas.
6. **Média, P. Corpo > Peso.** 28,4 em vez de 82,4 é guardado sem aviso, mostra "▼ 54" e baixa a sugestão de proteína de 132-181 g para 89-122 g. Só há Eliminar, não Editar. (42-28kg.png)
   Correção: se diferir mais de 10 % da última pesagem recente: "Confirmas 28,4 kg? A última pesagem foi 82,4 kg."
7. **Média, M. Exercícios.** A página de um exercício sem histórico só diz "Ainda não há séries registadas". Nada explica "Peck deck", "Face pull", "Puxada à frente" ou "Hip thrust". (13-ex-prensa.png)
   Correção: uma linha por exercício, ex.: "Sentado, puxas a barra de cima até ao peito. Trabalha as costas."
8. **Média, P. Registar treino.** "Bons para começar" só existe em Exercícios; no registo aparecem os 66 por ordem alfabética. (05-new.png, 06-ex.png)
   Correção: sem histórico, mostrar esse grupo primeiro na lista do registo.
9. **Média, P. Pesquisa e cardio.** Sem resultados: andar, caminhar, correr, aula, zumba, pilates, yoga, natação, puxar, remar, ponte, rabo, casa, elástico. "Caminhada" só dá Passadeira. "Barriga" traz elevações de gémeos. (10-search-caminhada.png)
   Correção: juntar "Caminhada", "Corrida" e "Aula de grupo" como cardio base; juntar sinónimos; tirar "barriga" dos gémeos.
10. **Média, P. Calorias > Evolução.** Abre em "Dia" com um "0 dias dentro da meta" enorme. Em "Semana", a seta recua um dia: a partir de terça foram precisos 2 toques para mudar de semana, e o seguinte não mudou nada. (36-evol.png, 45-evol-week.png)
    Correção: abrir em "Semana", a seta anda um período inteiro, retirar "Dia" (repete o Diário).
11. **Média, M. Relatório semanal.** Para quem quer emagrecer, abre com séries, volume (25 524 kg) e recordes; o peso vem no fim, faltam cintura e comparação do cardio. "Dias registados 2 de 7" à terça parece falha. (51-rel-light.png)
    Correção: linha de topo "5 treinos · 30 min de cardio · peso médio −0,4 kg"; cardio com "semana anterior: X min"; retirar o volume; na semana atual, "2 de 2 dias até hoje".
12. **Média, P. Proteína por kg.** A referência usa o peso total e é dirigida a "quem treina força". Com muito excesso de peso dá valores desnecessariamente altos. (23-prot.png)
    Correção: acrescentar "Se tens bastante peso a perder, um valor mais baixo pode chegar."
13. **Baixa, P. Cartão Peso.** Sob 81,5 kg lê-se "média dos últimos 7 dias: −0,3 kg", que parece dizer que a média é −0,3. Com poucas pesagens: "faltam 2 dias com pesagem nos 7 dias anteriores", impossível de cumprir. (50-dash-light.png, 44-measures-loss.png)
    Correção: "Média da semana: 81,7 kg (−0,3 kg que na anterior)" e "Pesa-te 2 vezes por semana para veres a tendência."
14. **Baixa, P. Diário.** "Editar consumo" e "Eliminar consumo" em cada alimento: 8 alimentos dão cerca de 2200 px de página. (33-day.png)
    Correção: tocar na linha abre editar/eliminar.
15. **Baixa, P. Arredondamentos.** 313 + 1488 não dá 1800; 2177 na Evolução e 2178 no relatório para o mesmo dia; proteína 72,3 no Diário e 72 no Início; média de calorias de 5 dias e de proteína de 4, sem dizer porquê (um pastel de nata sem proteína).
    Correção: arredondar tudo a inteiros, calcular o restante a partir do valor mostrado e escrever "1 dia sem proteína completa".

## Contas verificadas à mão
- Dia da conta nova: 1325,9 kcal, P 72,3, H 134,0, G 26,5. Certo.
- Proteína: 82,4 x 1,6 = 131,8 (132) e x 2,2 = 181,3 (181). Certo.
- Relatório 14-20 dez.: 2229,6 kcal em 5 dias; 177,1 g em 4 dias; 4 dias dentro de ±8 %. Certo.
- Peso: 81,70 contra 82,03 = −0,33 kg (−0,4 %); relatório 81,81 contra 82,17 = −0,35 kg (−0,4 %); −3,5 kg desde 14/10. Certo.
- IMC 81,5 / 1,78² = 25,7. Certo. Volume semanal não verificado.

## Não mexer
- Cardio com duração e distância opcional, sem repetições; flexões e prancha também têm os campos certos.
- Peso em cor neutra e tendência por média de 7 dias.
- "Comer menos não é automaticamente cumprir a meta": comer pouco não conta como sucesso; só dias concluídos entram na média.
- Frequentes num toque com Anular (vi o ecrã e a mensagem; não carreguei em Anular).
- "Quantas repetições ainda conseguias fazer?" em vez de RIR.
- Metas antigas ficam nos dias antigos.

## Não testado
IA por fotografia (desligada), consulta real ao Open Food Facts, email do relatório, telemóvel físico, modo offline. Não criei um modelo nem uma rotina até ao fim. Não testei editar ou repetir um treino.
Os dados de teste ficaram na conta nova da minha cópia (porta 3224).
