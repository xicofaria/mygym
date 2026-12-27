# Próximos passos

Lista da revisão de 22/12/2026, feita no browser por dois agentes no papel de UX
designer e dois no de personal trainer, que não participaram na construção da app.
Marcar cada ponto com o número do PR ou a versão que o resolve.

«×2»: encontrado por dois deles, sem falarem entre si. «✔»: repetido e confirmado.

Relatórios completos, com passos e correções propostas:
[UX do treino](archive/revisao-2026-12-22/ux-treino.md),
[UX geral](archive/revisao-2026-12-22/ux-geral.md),
[PT de força](archive/revisao-2026-12-22/pt-forca.md) e
[PT geral](archive/revisao-2026-12-22/pt-geral.md).
As capturas de ecrã que referem não foram guardadas no repositório.
Melhorias técnicas pendentes: [IMPROVEMENTS.md](IMPROVEMENTS.md).

## 1. Pode gravar ou aceitar dados errados (primeiro a fazer)
- [x] ✔ ×2 Mudar o peso numa série não muda a sugestão das seguintes; «Marcar todas como feitas» grava o peso antigo. (#108)
- [x] ✔ «Marcar todas como feitas» salta a série em que só se escreveu o peso, e o botão desaparece. (#108)
- [x] ✔ ×2 Trocar de exercício leva as séries já feitas para o novo, sem aviso. (#108)
- [x] ×2 Num dia planeado há três botões de registar e só um cumpre o plano. (1.1.0)
- [x] Aceita treinos em datas futuras. (1.1.0)
- [x] Valores improváveis entram sem pergunta: 375 kg em vez de 37,5; 28,4 kg de peso corporal; kJ no campo das kcal. (1.1.0)
- [x] A meta de calorias aceita valores perigosamente baixos (mínimo atual: 100 kcal). Proposta a decidir: aviso abaixo de 1200, mínimo de 800. (1.1.0)

## 2. Corpo, a página mais fraca
- [x] Tocar numa medida abre o gráfico fora do ecrã. (1.1.0)
- [x] O histórico mostra todas as linhas (63 na demo), quase tudo vazio. (1.1.0)
- [x] ×2 Não se pode corrigir uma medição, só eliminar; duas no mesmo dia ficam repetidas sem aviso. (1.1.0)
- [x] Coxa, braço e peito a descer aparecem a laranja, como aviso. (1.1.0)
- [x] O formulário vazio já mostra «manter rascunho» e «Descartar alterações». (1.1.0)

## 3. Treino, rotina e recordes
- [x] Depois de uma semana leve, sugerir as cargas normais e mostrar as duas sessões. (1.1.0)
- [x] Fazer um treino noutra data não cumpre o plano; falta «Fazer hoje» para um dia falhado. (1.1.0)
- [x] Escolher o exercício no treino como na página de Exercícios e nos modelos (sem histórico, «Bons para começar» primeiro). (1.1.0)
- [x] Trocar um exercício do modelo na mesma posição, tocando no nome. (1.1.0)
- [x] Formulário com 5 exercícios ocupa 4,2 ecrãs: recolher os completos; ajustes só no exercício em uso. (1.1.0)
- [x] Explicar no topo o cinzento e o ✓; o ✓ por fazer parece feito. (1.1.0)
- [x] Tocar noutro modelo a meio esconde o treino sem aviso. (1.1.0)
- [x] «sobram 3» não se percebe sem contexto. (1.1.0)
- [x] Dizer de que plano ou treino vêm as sugestões. (1.1.0)
- [x] O mesmo treino aparece com o nome dos músculos no plano e do modelo no histórico. (1.1.0)
- [x] Peso morto: passar de Lombar para Pernas, com Lombar como secundário (nova migração, porque a 0011 fica publicada). (1.1.0)
- [x] Carga nova com 1 ou 2 repetições não conta como recorde. (1.1.0)
- [x] Descanso por exercício; não iniciar depois do aquecimento; esconder em dias passados. (1.1.0)
- [x] Gráfico das elevações com e sem peso extra separado. (1.1.0)
- [x] Botão «Rotina e modelos»; textos do rascunho sem «servidor» nem «localmente». (1.1.0)

## 4. Calorias
- [x] Alimentos comuns portugueses já incluídos (60 a 100), de uma tabela com licença compatível. (1.1.0)
- [x] ×2 Diário com uma linha por alimento, em vez de dois botões grandes. (1.1.0)
- [x] Produtos: linha tocável e código de barras no topo. (1.1.0)
- [x] Estado do dia explicado uma só vez: «Terminei o dia». (1.1.0)
- [x] Ajudar quem não sabe que meta pôr; nota sobre proteína para quem tem muito peso a perder. (1.1.0)
- [x] Evolução: abrir em «Semana», e a seta andar um período inteiro. (1.1.0)
- [x] Arredondamentos que não somam (313 + 1488 ≠ 1800; 2177 e 2178 para o mesmo dia). (1.1.0)

## 5. Outras páginas e consistência
- [x] No telemóvel, o aviso «Atualização disponível» tapa «Guardar treino» até se escolher uma opção. (1.1.0)
- [x] Mesma largura em todas as páginas no computador. (1.1.0)
- [x] Início: hoje = treino + comida; sem repetir o gráfico do Corpo; «+ Registar treino». (1.1.0)
- [x] Relatório: séries por músculo em vez do volume total; resumo no topo; «2 de 2 dias até hoje». (1.1.0)
- [x] Datas em texto próprio, para não aparecer 12/22/2026 em browsers em inglês. (1.1.0)
- [x] Texto a 200 %: barra inferior e botões cortados. (1.1.0)
- [x] «Please fill out this field.» em Novo exercício. (1.1.0)
- [x] Cartão do peso: separar a média da variação. (1.1.0)
- [x] Uma linha a explicar cada exercício; mais sinónimos e exercícios em falta («caminhada», «corrida», «aula de grupo», fundos na máquina, romeno com halteres, sumo…). (1.1.0)
- [x] Letra de 9–10 px e quadrados de 12 px no calendário; títulos e seletores com estilos diferentes. (1.1.0)

## 6. Ficou da revisão de 24/12/2026
Quatro revisores novos (dois de UX, dois de PT) viram a 1.1.0 no browser. Nenhum achado
bloqueava; os de gravidade média foram corrigidos antes de publicar. Falta:
- [ ] Pratos e produtos portugueses que a tabela usada não tem: pastel de nata, broa, caldo verde, chouriço, alheira, bacalhau à Brás, arroz de pato, feijoada, francesinha, queijo fresco e requeijão. Precisam de outra fonte com licença compatível. Procurada a 25/12/2026: nenhuma fonte livre os cobre; os cinco pratos (caldo verde, bacalhau à Brás, arroz de pato, feijoada, francesinha) podem ser calculados por receita, como estimativa.
- [x] Num exercício sem histórico, um peso impossível (375 kg) entra sem pergunta. (1.2.0)
- [ ] Elevações assistidas na máquina: só com recordes em que menos peso é melhor. Numa versão própria: mexe em recordes, sugestões, gráficos e relatório.
- [x] Pesquisas sem resultado: press Arnold, good morning, burpees, kettlebell, natação, elástico. (1.2.0)
- [x] «Sem ligação ao servidor.» continua a aparecer nos erros de rede. (1.2.0)
- [ ] Experimentar «Terminar treino» e a partilha num iPhone e num Android reais.

## 7. Revisão de 25/12/2026
Quatro agentes (dois de UX, dois de PT) usaram a 1.1.1 no browser. O novo desenho ficou guardado para a 1.5.0:
- [ ] Aplicar a [proposta da 1.5.0](propostas/1.5.0/README.md): a mesma app, com menos coisas.

Erros encontrados, que não dependem do desenho e podem sair antes:
- [x] ✔ ×2 Ao escrever o primeiro peso, as linhas sobem debaixo do dedo e o toque seguinte cai noutro botão. (1.1.2)
- [x] ✔ ×2 Depois de uma paragem longa, sugere a carga antiga sem aviso, e volta a sugeri-la após um regresso mais leve. Proposta: a partir de quatro semanas, peso vazio e «Começa com cerca de metade do peso e sobe se for fácil.» (1.1.2)
- [x] ✔ A folha de escolher exercício salta ao escrever, guarda a pesquisa anterior e não deixa criar um exercício que não exista. (1.1.2)
- [x] ✔ Terminar com metade das séries por fazer guarda sem perguntar; «Voltar» mostra depois um treino sem plano em branco. (1.1.2)
- [x] ✔ Ao subir o peso, as séries seguintes mantêm as repetições antigas. (1.1.2)
- [x] ✔ ×2 O descanso continua a contar depois de terminar e aparece no treino seguinte. (1.1.2)
- [x] ✔ A rotina não avisa que falta «Planear». (1.1.2)
- [x] ✔ A variação do peso no Relatório não é igual à de Corpo. (1.1.2)
- [x] ✔ ×2 «Trocar» sugere primeiro outros músculos. (1.1.2)
- [x] ✔ O mesmo músculo aparece como «Costas» e «Dorsal». (1.1.2)
- [x] Pesquisar «pão com queijo» não mostra nada, embora as partes existam. (1.1.2)

Encontrados na mesma revisão, fora da lista acima:
- [x] As respostas sobre o esforço abriam tapadas pela barra de baixo. (1.2.0)
- [x] Editar um treino guardado mostrava o descanso e um texto que não se aplicava. (1.2.0)
- [x] As explicações para principiantes desapareciam no segundo dia de treino. (1.2.0)
- [x] A explicação da IA sobre a máquina aparecia cortada a meio de uma frase. (1.2.0)
- [x] A nota de proteína mostrava 177–244 g a quem pesa 113 kg. (1.2.0)

## Não mexer (os revisores elogiaram)
Alimentos frequentes num toque com «Anular», lista de Treinos, pesquisa de exercícios, «Última vez», cardio sem repetições, recuperação de rascunhos, tendência do peso em cor neutra.

## Testes da 1.3.0 com contas inventadas (27/12/2026)

Feitos por dois agentes de IA, no papel de personal trainer e de nutricionista. O que ficou por fazer:

- [ ] «Peixe-espada» mostra espadarte, que é outro peixe, sem dizer que não o temos.
- [ ] No diário, lembrar as alergias marcadas ao registar um alimento que as pode ter.
- [ ] Em «Ajustar o dia» por excesso, cortar o azeite antes da batata ou do arroz.
- [ ] Pequenos-almoços mais habituais para quem não pode comer pão nem laticínios.
- [ ] Juntar skyr, proteína em pó e pastel de nata aos alimentos comuns.
- [ ] Sugerir subir a carga quando todas as séries saem como planeado.
- [ ] Confirmar com a IA real a última correção do pedido «mais proteína».
