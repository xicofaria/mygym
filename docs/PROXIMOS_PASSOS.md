# Próximos passos

Lista da revisão de 22/12/2026, feita no browser por dois agentes no papel de UX
designer e dois no de personal trainer, que não participaram na construção da app.
Marcar cada ponto com o número do PR que o resolve.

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
- [ ] ×2 Num dia planeado há três botões de registar e só um cumpre o plano.
- [ ] Aceita treinos em datas futuras.
- [ ] Valores improváveis entram sem pergunta: 375 kg em vez de 37,5; 28,4 kg de peso corporal; kJ no campo das kcal.
- [ ] A meta de calorias aceita valores perigosamente baixos (mínimo atual: 100 kcal). Proposta a decidir: aviso abaixo de 1200, mínimo de 800.

## 2. Corpo, a página mais fraca
- [ ] Tocar numa medida abre o gráfico fora do ecrã.
- [ ] O histórico mostra todas as linhas (63 na demo), quase tudo vazio.
- [ ] ×2 Não se pode corrigir uma medição, só eliminar; duas no mesmo dia ficam repetidas sem aviso.
- [ ] Coxa, braço e peito a descer aparecem a laranja, como aviso.
- [ ] O formulário vazio já mostra «manter rascunho» e «Descartar alterações».

## 3. Treino, rotina e recordes
- [ ] Depois de uma semana leve, sugerir as cargas normais e mostrar as duas sessões.
- [ ] Fazer um treino noutra data não cumpre o plano; falta «Fazer hoje» para um dia falhado.
- [ ] Escolher o exercício no treino como na página de Exercícios e nos modelos (sem histórico, «Bons para começar» primeiro).
- [ ] Trocar um exercício do modelo na mesma posição, tocando no nome.
- [ ] Formulário com 5 exercícios ocupa 4,2 ecrãs: recolher os completos; ajustes só no exercício em uso.
- [ ] Explicar no topo o cinzento e o ✓; o ✓ por fazer parece feito.
- [ ] Tocar noutro modelo a meio esconde o treino sem aviso.
- [ ] «sobram 3» não se percebe sem contexto.
- [ ] Dizer de que plano ou treino vêm as sugestões.
- [ ] O mesmo treino aparece com o nome dos músculos no plano e do modelo no histórico.
- [ ] Peso morto: passar de Lombar para Pernas, com Lombar como secundário (nova migração, porque a 0011 fica publicada).
- [ ] Carga nova com 1 ou 2 repetições não conta como recorde.
- [ ] Descanso por exercício; não iniciar depois do aquecimento; esconder em dias passados.
- [ ] Gráfico das elevações com e sem peso extra separado.
- [ ] Botão «Rotina e modelos»; textos do rascunho sem «servidor» nem «localmente».

## 4. Calorias
- [ ] Alimentos comuns portugueses já incluídos (60 a 100), de uma tabela com licença compatível.
- [ ] ×2 Diário com uma linha por alimento, em vez de dois botões grandes.
- [ ] Produtos: linha tocável e código de barras no topo.
- [ ] Estado do dia explicado uma só vez: «Terminei o dia».
- [ ] Ajudar quem não sabe que meta pôr; nota sobre proteína para quem tem muito peso a perder.
- [ ] Evolução: abrir em «Semana», e a seta andar um período inteiro.
- [ ] Arredondamentos que não somam (313 + 1488 ≠ 1800; 2177 e 2178 para o mesmo dia).

## 5. Outras páginas e consistência
- [ ] No telemóvel, o aviso «Atualização disponível» tapa «Guardar treino» até se escolher uma opção.
- [ ] Mesma largura em todas as páginas no computador.
- [ ] Início: hoje = treino + comida; sem repetir o gráfico do Corpo; «+ Registar treino».
- [ ] Relatório: séries por músculo em vez do volume total; resumo no topo; «2 de 2 dias até hoje».
- [ ] Datas em texto próprio, para não aparecer 12/22/2026 em browsers em inglês.
- [ ] Texto a 200 %: barra inferior e botões cortados.
- [ ] «Please fill out this field.» em Novo exercício.
- [ ] Cartão do peso: separar a média da variação.
- [ ] Uma linha a explicar cada exercício; mais sinónimos e exercícios em falta («caminhada», «corrida», «aula de grupo», fundos na máquina, romeno com halteres, sumo…).
- [ ] Letra de 9–10 px e quadrados de 12 px no calendário; títulos e seletores com estilos diferentes.

## Não mexer (os revisores elogiaram)
Alimentos frequentes num toque com «Anular», lista de Treinos, pesquisa de exercícios, «Última vez», cardio sem repetições, recuperação de rascunhos, tendência do peso em cor neutra.
