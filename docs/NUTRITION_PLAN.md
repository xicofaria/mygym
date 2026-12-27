# Plano nutricional — como se calculam os números

O plano é calculado por código em [`nutrition-plan.ts`](../src/lib/nutrition-plan.ts), nunca
pela IA. O mesmo perfil dá sempre o mesmo plano. É uma estimativa para adultos saudáveis e
não substitui um nutricionista. As regras foram definidas e revistas por agentes de IA a partir das
fontes abaixo: nenhum nutricionista as validou.

## Resumo

| Passo | Regra |
| --- | --- |
| Energia em repouso | Mifflin-St Jeor: `10 × peso + 6,25 × altura − 5 × idade`, `+ 5` (homem) ou `− 161` (mulher) |
| Manutenção | repouso × fator de atividade |
| Meta de energia | manutenção ± percentagem do objetivo, com limite em kcal e mínimo de segurança |
| Proteína | 1,8 g/kg (perder gordura, ganhar músculo) ou 1,6 g/kg (ganhar peso), sobre o peso de referência |
| Gordura | 30 % da energia |
| Hidratos | o que falta para a meta |

A energia é arredondada a 10 kcal e os macros ao grama; a soma dos macros fica a 2 kcal da
meta, no máximo.

## Energia

**Repouso.** A Mifflin-St Jeor foi feita com 498 adultos dos 19 aos 78 anos [1] e, entre as
equações comuns, é a que mais vezes acerta a menos de 10 % do valor medido [2]. Continua a
errar em pessoas concretas, e as pessoas mais velhas estão pouco representadas.

**Porque a gordura corporal não muda a energia.** Em atletas amadores, a equação de Cunningham
(`22 × massa sem gordura + 500`) acertou mais, mas com a massa sem gordura medida em laboratório
[3]. Com bioimpedância, essa massa pode errar mais de 6 kg [4], ou seja, mais de 130 kcal só da
leitura. Além disso, pondo 68 kg de massa magra nas fórmulas de [1] e de [3], a diferença é de
cerca de 240 kcal (conta nossa). Trocar de equação daria mais casas decimais, não mais certeza. Consequência
conhecida: em pessoas muito musculadas, a manutenção pode sair baixa.

**Atividade.** Os fatores seguem as classes da FAO: 1,40–1,69 sedentária ou leve, 1,70–1,99
ativa, 2,00 ou mais vigorosa [5]. Uma hora diária de exercício leva alguém sedentário de cerca
de 1,55 para 1,75 [5].

| Nível | Fator | O que o número pressupõe |
| --- | --- | --- |
| `low` | 1,4 | 0 a 1 treino por semana, trabalho sentado |
| `light` | 1,55 | 2 a 5 treinos, trabalho sentado |
| `moderate` | 1,7 | trabalho em pé ou a andar |
| `high` | 1,9 | trabalho físico, ou 6 ou mais treinos |

O treino e o trabalho contam juntos porque quem treina muito, mas passa o dia sentado, escolhia uma
classe alta demais. Os fatores não mudaram.

O nível mais alto fica abaixo de 2,0 por prudência nossa: é fácil sobrestimar a própria atividade.

O nível já inclui os treinos: os treinos registados na app nunca se somam à meta.

**Défice ou excedente**, em percentagem da manutenção, com limite por dia:

| Objetivo | Suave | Normal | Limite pelo peso |
| --- | --- | --- | --- |
| Perder gordura | −10 %, até 400 kcal | −20 %, até 500 kcal | 0,7 % do peso por semana |
| Ganhar músculo | +5 %, até 150 kcal | +10 %, até 300 kcal | 0,5 % do peso por semana |
| Ganhar peso | +10 %, até 300 kcal | +20 %, até 500 kcal | 0,5 % do peso por semana |

- *Perder:* défices acima de 500 kcal prejudicam a massa magra de quem treina [6]. Atletas que
  comeram 19 % menos e perderam 0,7 % do peso por semana ganharam massa magra; com 30 % menos,
  não [7].
- *Ganhar músculo:* recomenda-se 10–20 % e 0,25–0,5 % do peso por semana, com prudência em
  quem já é avançado [8]. Num estudo pequeno, um excedente maior deu sobretudo gordura [9].
  Usamos a ponta baixa.
- *Ganhar peso:* o NHS sugere 300 a 500 kcal a mais por dia [10].
- O ritmo *suave* é escolha nossa: não vem de um estudo.
- **Só ritmo suave**, mesmo que se escolha o normal: a perder, a partir dos 65 anos; a ganhar
  músculo, com IMC de 30 ou mais.

O peso-alvo tem de ficar abaixo do atual para perder e acima para ganhar.

**Exceção: ganhar músculo com o mesmo peso.** É um objetivo comum no ginásio, sobretudo para quem
começa. Conta como «mesmo peso» um alvo até 0,5 kg acima ou abaixo, para a média de 7 dias não o
transformar numa recusa. A meta é a manutenção, com a proteína de ganhar músculo, sem mudança de
peso prevista e sem prazo. Só se aplica com IMC atual de 18,5 ou mais: abaixo disso, é preciso ganhar
peso. Se a manutenção ficar abaixo do mínimo de energia, vale o mínimo e mostra-se o pequeno ganho;
se o mínimo passar a manutenção em mais de 5 %, não há plano (`outside_safe_range`). Um alvo
claramente mais baixo é perder gordura.

## Macros

**Proteína.** O ganho de massa magra deixa de aumentar perto de 1,6 g/kg [11]; para construir e
manter músculo bastam 1,4–2,0 g/kg [12]. Com défice as necessidades sobem, por isso 1,8.
Nunca passa de 35 % da energia, o limite superior habitual [13].

**Peso de referência.** O excesso de gordura não precisa dessa proteína. Conta o peso atual, até
ao peso com IMC 25. Se houver gordura corporal, conta `massa sem gordura ÷ 0,8`, sempre entre o
peso com IMC 25 e com IMC 30, e nunca mais do que o peso atual. Assim uma pessoa musculada
não é tratada como tendo excesso de peso, e uma leitura errada tem efeito limitado. Uma revisão
sobre obesidade aponta para pelo menos 1,2 g/kg, com o peso limitado ao IMC 30 [14]; esta regra
fica acima disso.

**Gordura e hidratos.** A EFSA indica 20–35 % da energia para gordura e 45–60 % para hidratos
[15]. Com 30 %, a gordura fica acima de 0,5 g/kg, o mínimo usado em musculação [8]. Os hidratos
são o resto e nunca ficam abaixo de 100 g. Em pessoas pequenas e pouco ativas podem descer até
cerca de 35 % da energia, porque preferimos manter a proteína; não é uma dieta sem hidratos. São
valores de orientação: só a energia e a proteína passam a meta.

## Ritmo e prazo

O ritmo é um intervalo: `kcal por dia × 7`, a dividir por 7700 (o valor habitual por quilo) e por
10 000 (30 % acima). O corpo adapta-se: a resposta do peso é lenta, com cerca de um ano para metade
da mudança [16], e, num estudo, a perda foi em média 67 % da prevista, entre 39 % e 94 % [17]. Por
prudência nossa, o prazo mais longo conta só com metade do ritmo mais rápido. Usamos o mesmo para
ganhar, por falta de melhor evidência.

`weeklyChangeKg` tem sinal e vai do menor para o maior: a perder, `min` é a perda mais rápida.
Se o alvo ficar a mais de 52 semanas mesmo no melhor caso, não há prazo (`target_far_away`):
convém uma etapa intermédia. O critério é o melhor caso, e não o pior, para não chamar «longe» a
4 kg em ritmo suave (30 a 59 semanas).

A manutenção é uma estimativa, com um erro habitual de cerca de ±10 %, que pode ser tão grande como
o défice. O plano é um ponto de partida: ao fim de 3 a 4 semanas, ajusta-se pela tendência do peso.
A mudança da primeira semana é sobretudo água.

**Peso não é músculo.** Em homens, a média foi de 1,5 kg de massa muscular ou magra em cerca de
10 semanas; entre os já treinados foi menor, embora sem diferença estatística [18]. Em mulheres,
1,5 kg em 15 semanas [19]. O ritmo abranda depois. A app não promete quilos de músculo.

## Limites de segurança

| Limite | Valor | Porquê |
| --- | --- | --- |
| Energia mínima | 1200 kcal (mulher), 1500 (homem) | mínimos dos intervalos usados para perder peso [20]; os 800 da meta manual são só um limite técnico |
| Défice mínimo | 5 % da manutenção | menos do que isto perde-se no erro da estimativa |
| IMC do alvo | 18,5 ou mais | abaixo é baixo peso segundo a OMS [21] |
| IMC para começar a perder | 20 ou mais | escolha prudente nossa: pouco a ganhar e mais risco |
| IMC do alvo a perder, a partir dos 65 anos | 22 ou mais | limite de IMC baixo a partir dos 70 [22], antecipado por prudência |
| IMC para ter qualquer plano | 17 ou mais | abaixo há défice energético crónico, seja qual for a atividade [23] |
| IMC do alvo ao ganhar peso | abaixo de 30 | não se propõe chegar à obesidade |
| IMC do alvo ao ganhar músculo | abaixo de 35 | há pessoas musculadas acima de 30; o limite é escolha nossa e não se aplica a manter o peso |

Um homem pequeno e pouco ativo pode receber uma meta entre 1500 e 1800 kcal. Subir o mínimo para
1800 deixaria muitos sem plano; nesse intervalo, a escolha dos alimentos conta mais.

Não há plano quando:

| Código | Situação |
| --- | --- |
| `under_age` | menos de 18 anos; é a primeira verificação |
| `implausible_input` | valores impossíveis: altura fora de 120–230 cm, peso fora de 25–300 kg, IMC acima de 80, gordura fora de 3–70 % |
| `already_underweight` | IMC atual abaixo de 17, ou abaixo de 18,5 ao querer perder |
| `target_direction` | o alvo não corresponde ao objetivo |
| `target_underweight` | o alvo é baixo demais, ou quer perder com IMC entre 18,5 e 20 |
| `target_obese` | ganhar peso até IMC 30 ou mais, ou músculo até IMC 35 ou mais (exceto com o mesmo peso) |
| `older_adult_loss` | perder a partir dos 65 anos com IMC abaixo de 30 |
| `no_safe_deficit` | o mínimo de energia deixa menos de 5 % de défice |
| `outside_safe_range` | só o mínimo de energia já faria ganhar peso depressa demais ou, com o mesmo peso, passa a manutenção em mais de 5 %; caso raro, em pessoas mais velhas, muito pequenas e pouco ativas |

O aviso `see_doctor` aparece ao ganhar com IMC entre 17 e 18,5, porque um peso baixo precisa de uma
causa, e com IMC de 40 ou mais.

A partir dos 65 anos há sempre um aviso (`older_adult`). A ESPEN desaconselha dietas de perda de
peso a pessoas mais velhas com excesso de peso sem obesidade; com obesidade, pede avaliação
individual, défice de cerca de 500 kcal no máximo e pelo menos 1 g/kg de proteína [24].

## Refeições

A IA só escolhe os alimentos, a partir de uma lista já filtrada. O que se pode comer, as
quantidades, os totais e as trocas são calculados por código em
[`meal-plan.ts`](../src/lib/meal-plan.ts), com a tabela de
[`meal-food-traits.ts`](../src/lib/meal-food-traits.ts). Trocar, mudar quantidades e acertar o dia
não gastam pedidos.

**Alergias e intolerâncias.** São os 14 alergénios da lei europeia [29], mais a lactose em separado.
Cada um dos 117 alimentos do plano tem os seus, pelo produto que se costuma comprar e não só pelo alimento
puro. Um alergénio entra na tabela quando:

- o alimento é feito dele, ou os rótulos em Portugal costumam declará-lo;
- aparece como «pode conter» em cerca de 10 % ou mais dos rótulos vistos [31];
- são sulfitos e a lei permite juntá-los a esse alimento [30].

Uma segunda tabela, feita à parte por outro agente de IA, foi junta a esta: conta o que qualquer das
duas indica, e um teste impede que um alergénio desapareça. Na dúvida, fica de fora: perder um
alimento custa menos do que uma reação. Por isso a alergia ao leite ou à soja também tira o pão, e a
aveia conta sempre como glúten [29]. Os rótulos foram poucos (4 a
60 por tipo de produto) e nem todos os tipos tinham dados: é uma tabela prudente, não uma garantia.
A app não conhece marcas nem vestígios. **Confirma sempre os rótulos** e, com uma alergia grave,
fala antes com o teu médico.

**Sem glúten.** Pão sem glúten só é proposto a quem evita o glúten; tortitas de arroz e de milho, a
todos. Os seus alergénios vêm de rótulos vendidos em Portugal, vistos no Open Food Facts a 2026-12-27:
em 21 tortitas de arroz simples, soja 19 %, leite 14 %, sésamo 14 % e glúten 5 %; em 19 de milho, soja
26 %, leite 11 %, sésamo 5 %. Contam por isso com leite, soja e sésamo. Houve poucos rótulos de pão sem
glúten, que fica com todos os alergénios do pão menos o glúten. Com doença celíaca, só servem produtos
com «sem glúten» no rótulo.

**Juntar e tirar.** «Adicionar alimento» pesquisa só os alimentos do plano que a pessoa pode comer, e
junta a quantidade habitual. Um alimento só do diário nunca entra no plano: a pesquisa diz porquê e abre
o diário. O último alimento de uma refeição não se tira.

**Lactose não é leite.** A alergia ao leite tira tudo o que tem ou pode ter leite, também o que se
vende sem lactose. A intolerância à lactose deixa ficar os queijos curados (Edam e Emmental, com 0 g de
açúcares nos dados usados), os alimentos só com vestígios de leite e o que se encontra à venda em
Portugal numa versão sem lactose: leite meio-gordo e magro, iogurtes naturais, manteiga e café com
leite. Aparecem com esse nome («Leite meio-gordo sem lactose»). Leite gordo, mozzarella, iogurte grego,
puré, bolachas e chocolate ficam de fora: não se encontrou um produto claro. Os valores nutricionais são
os do alimento normal, porque a lactose é dividida em dois açúcares e não retirada.

**Nunca entram num dia:** álcool, refrigerantes e formas cruas de alimentos que se comem cozinhados
(arroz, massa, carne, salmão, carapau e ovo). Croissant, batatas fritas, bolachas, chocolate, açúcar,
café, fiambre, presunto e bacalhau salgado podem ser escolhidos, mas nem a app nem a IA os juntam por si, e só se
propõem em troca de outro deste grupo. A IA nem os recebe: chegou a pôr 220 g de bacalhau salgado num jantar.
Com mais de 5 g de sal por 100 g, a app avisa que o alimento tem muito sal.

**Quantidades.** O que a app propõe tem mínimo, máximo e passo: ovos, fatias, iogurtes e latas
inteiros, 10 g de arroz, no máximo 300 g de arroz ou massa. O que a pessoa escreve vai até três vezes
esse máximo (`foodStep`), só para apanhar enganos.

| Regra | Valor |
| --- | --- |
| Energia do dia | até 5 % acima ou abaixo da meta |
| Proteína do dia | 95 % a 130 % da meta; primeiro tenta-se até 120 % |
| Hidratos e gordura | até 15 % acima ou abaixo da orientação (ver [Macros](#macros)), só quando a app escolhe as quantidades |
| Gordura | sempre entre 20 % e 45 % da energia |
| Proteína do almoço e do jantar | 100 g de carne ou peixe, 2 ovos, 1 lata ou 2 sardinhas; sem isso, 150 g de tofu ou 200 g de leguminosas |
| Arroz, massa, batata e pão | até 400 g cozinhados por refeição; pão e cereais secos contam 2,3 vezes e as leguminosas metade |
| Fruta e legumes | 400 g ou mais [32]; 300 g abaixo de 1500 kcal |
| Carne de vaca e de porco, fiambre e presunto incluídos | numa só refeição e até 200 g por dia; o limite semanal recomendado é 350–500 g, cozinhada [33] |
| Azeite e ovos | até 40 g e até 4 ovos por dia |
| Pequeno-almoço, almoço, lanches, jantar | 15–33 %, 22–39 %, 8–26 % e 20–37 % da energia |
| Alimentos por refeição | 2 a 6 |

Tirando a energia e as fontes indicadas, os números desta tabela são **escolhas nossas**, para dar pratos
que uma pessoa comum coma; não vêm de um estudo. A alface conta, no máximo, para metade da fruta e
legumes, e a sopa conta por metade do peso.

**Refeições que façam sentido.** Nunca há duas variantes do mesmo na mesma refeição: dois arrozes, dois
pães, dois leites, carne com peixe. Dois acompanhamentos só quando um é pão. Aveia e corn flakes só com
leite, iogurte ou bebida de soja: por grama, pelo menos 4 g de leite ou bebida de soja, ou 3 g de iogurte.
Se o líquido não puder crescer, baixa a aveia. Se faltar energia, entra primeiro pão ou cereais no
pequeno-almoço e nos lanches que não os tenham (sem eles, batata-doce ao pequeno-almoço); depois crescem as porções; só no fim se juntam outros
alimentos. Se sobrar proteína, baixa primeiro a dos lanches. A um almoço de leguminosas não se junta carne.

**Preferências**, que nunca impedem um dia: 25 a 60 g de fibra, 20 g de proteína ao pequeno-almoço, pão,
queijo e conservas uma vez cada, acompanhamentos diferentes ao almoço e ao jantar, até meio abacate
(80 g) por refeição, nada de batata-doce nos lanches (exceto antes do treino), e mel ou compota só com pão, cereais, leite ou iogurte. Estes valores, como os da aveia, são escolhas nossas.

**O que cede.** Quando não cabe tudo, a ordem é: alergias (nunca cedem), energia, pratos com sentido,
hidratos e gordura, preferências. Com muitas alergias ou metas fora do comum, o acompanhamento pode
subir e a proteína do prato descer. Se nem assim der, não há dia. Antes de gastar um pedido, `canCompose`
verifica no telemóvel se é possível; com listas a evitar muito longas pode, raramente, dizer que não
quando ainda havia uma combinação. Um dia que ele aceitou nunca é recusado depois.

**Hora do treino.** É opcional e serve para arrumar o dia, não para o mudar: as mesmas quatro refeições,
a mesma meta e o mesmo plano nos dias de descanso. A resposta diz que refeição fica antes e qual fica depois:

| Quando treina | Antes | Depois |
| --- | --- | --- |
| Antes do pequeno-almoço | só a fruta, se quiser | Pequeno-almoço |
| Antes do almoço | Pequeno-almoço | Almoço |
| Antes do jantar | Lanches | Jantar |
| Depois do jantar | Jantar | nada de especial |
| Varia, ou não treina | — | — |

São preferências, juntas às de cima, para um plano novo e para «Ajustar o dia» do dia inteiro:

| Preferência | Pequeno-almoço ou lanches antes | Jantar antes |
| --- | --- | --- |
| Hidratos | 0,5 g/kg, pelo menos 30 g | — |
| Gordura | até 30 % da energia da refeição | até 35 % |
| Fibra | até 15 g ao pequeno-almoço, 10 g nos lanches | até 15 g |
| Alimentos a deixar para outra refeição | leguminosas, frutos secos e abacate | leguminosas |

Na refeição de depois, 0,3 g/kg de proteína, pelo menos 20 g. O peso é o que serve de base à proteína do
dia (a proteína da meta a dividir por 1,8).

- **O que cede:** primeiro a fibra, depois a gordura, os hidratos e, no fim, a proteína de depois. Tudo isto
  cede às alergias, à energia, aos pratos com sentido e aos hidratos e gordura do dia. Se um dia não sai com estas
  preferências, tenta-se sem elas, por isso nunca impedem um dia. Falhar uma não aparece no ecrã.
- **Batata-doce:** nos lanches antes do treino deixa de ser evitada; é útil a quem não pode comer pão nem cereais.
- **Trocas:** na refeição de antes, os alimentos a deixar para outra ficam no fim da lista, mas continuam lá.
  Mudanças pedidas por palavras e acertos depois de comer outra coisa não olham para a hora do treino.
- **A prova é fraca.** O total do dia conta muito mais do que a hora: com a mesma proteína no dia, a hora quase
  não fez diferença [34], e antes ou depois deu o mesmo em 21 homens [35]. A quem já comeu, juntar mais
  hidratos antes de um treino normal traz pouco [36]. Os 0,3 g/kg seguem revisões sobre a proteína por refeição [12, 37]; os limites de
  gordura e fibra vêm de provas longas [38]. Os números são **escolhas nossas**, acertadas entre agentes de
  IA. Nenhum nutricionista os validou.

**Trocas.** Só por alimentos com o mesmo papel, próprios da refeição e que façam sentido com o resto dela.
Há duas exceções: nos lanches sem pão nem cereais possíveis, fruta ou frutos secos vêm antes da
batata-doce; e um alimento que deixou de ser permitido, sem outro do mesmo papel, dá lugar a qualquer um
que sirva. Se nada servir por causa do limite de fruta e legumes da refeição, esse limite não conta. Os que também têm de sair não contam para o que faz sentido, por isso a ordem não importa.
A quantidade é a que mais aproxima calorias e proteína do alimento trocado. Vêm primeiro os que ainda
não estão no dia e, entre esses, os mais próximos. O que a pessoa escreve à mão pode passar estes
limites; as trocas e «Ajustar o dia» não os pioram, e nunca há aviso sobre hidratos ou gordura.

**Comer outra coisa.** O dia soma o que está no diário nas refeições já comidas e o plano nas outras.
«Ajustar o dia» muda só as que faltam comer, e só para hoje:

- Cada uma fica entre 70 % e 130 % das calorias do dia normal. Conta-se sempre a partir do dia normal,
  por isso carregar duas vezes não corta duas vezes. Estes limites são escolhas nossas.
- Nenhum alimento desaparece. Ao almoço e ao jantar fica uma porção de carne, peixe, ovos ou
  leguminosas, e os legumes não descem da porção habitual. O que a pessoa escreveu à mão não muda.
- Primeiro contam as calorias, depois a proteína. Hidratos e gordura não contam aqui.
- Se faltam calorias e já há proteína suficiente, crescem primeiro os acompanhamentos e a fruta.
- Se o limite não chega para voltar à meta, o dia fica o mais perto possível e a app di-lo. Proteína a
  mais não é um problema a corrigir. Nunca se propõe saltar refeições nem compensar no dia seguinte.

**Pedir uma mudança.** A IA só escolhe os alimentos das refeições a mudar; as quantidades são calculadas
aqui. A mudança é feita tal como foi pedida ou não é feita: nada se junta nem se tira por conta da app.

- Os alimentos que já lá estavam partem da quantidade que tinham. As outras refeições só mexem se a
  refeição mudada, sozinha, não chegar para a meta.
- «Mais arroz» ou «menos arroz» muda cerca de um terço, pelo menos um passo. Essa quantidade fica, e o
  resto do dia compensa como puder. Quem pede mais pode passar o máximo que a app propõe: até 400 g de
  acompanhamento cozido na refeição e, nos outros alimentos, até uma vez e meia. Os limites do dia para
  carne vermelha, azeite e ovos não se passam. Mais aveia leva mais leite ou iogurte. Se já está no
  limite, não há mudança.
- «Mais proteína» só dá uma proposta se as refeições mudadas ficarem mesmo com mais: a conta é da app. Se
  não ficarem, a IA tenta outra vez; se voltar a falhar, não há mudança.
- Quem pede decide: se a meta ficar fora de alcance, cedem as preferências e depois as margens, e o dia
  fica o mais perto possível, primeiro em calorias e depois em proteína. O alimento pedido entra com
  uma porção a sério.
- Um alimento proibido, em qualquer refeição, anula a mudança. O mesmo acontece com dois arrozes na
  mesma refeição, aveia sem líquido, um almoço ou jantar sem proteína, ou mais de 200 g de carne vermelha,
  40 g de azeite ou 400 g de acompanhamento cozido por refeição.
- Com refeições já comidas valem os mesmos 70 % a 130 % do dia normal, e o dia fica o mais perto
  possível da meta. As refeições comidas não mudam.

## Porque não se pergunta a massa muscular

- **Massa muscular** muda de sentido com o aparelho. A Tanita soma o músculo esquelético, o liso e a
  água neles [25]; a InBody mostra só o esquelético [26]. A mesma pessoa pode ter dois números
  muito diferentes, ambos certos, e a app não sabe qual foi escrito.
- **Massa magra (sem gordura)** é tudo menos gordura: músculo, órgãos, ossos e água. Não se
  pergunta, calcula-se: `peso × (1 − gordura ÷ 100)`.
- **Gordura corporal (%)** significa o mesmo em todos os aparelhos, embora também erre: face ao
  método de referência, os limites de concordância cobrem 15 a 20 pontos [4].

Por isso:

1. O plano só precisa de sexo, idade, altura, peso, atividade e objetivo. **Não saber mais nada
   é o caso normal**, não um plano pior.
2. A gordura corporal é opcional. Só afina a proteína, dentro de limites, e nunca muda as calorias.
3. O alvo é um peso com um ritmo. Uma meta em quilos de músculo seria menor do que o erro da
   maioria das balanças.
4. Para acompanhar: média semanal do peso, cintura e cargas no treino. Quem mede a gordura deve usar
   o mesmo aparelho nas mesmas condições. Os aparelhos repetem bem a própria leitura [27], mesmo
   quando está errada. Até numa DXA, só conta uma mudança superior a 2,77 vezes o erro de precisão
   [28].

## Fontes

Nas fontes 1, 2, 4, 6, 7, 9, 11–13, 16, 17 e 27 foi lido o resumo; nas restantes, o texto ou as
secções relevantes. Consultadas em 26/12/2026.

1. [Mifflin et al., 1990](https://europepmc.org/article/MED/2305711)
2. [Frankenfield et al., 2005](https://europepmc.org/article/MED/15883556)
3. [ten Haaf e Weijs, 2014](https://europepmc.org/article/PMC/PMC4183531)
4. [Bioimpedância face a quatro compartimentos, revisão de 2026](https://europepmc.org/article/PMC/PMC12922097)
5. [FAO/OMS/UNU, 2004, capítulo 5](https://www.fao.org/4/y5686e/y5686e07.htm)
6. [Murphy e Koehler, 2022](https://europepmc.org/article/MED/34623696)
7. [Garthe et al., 2011](https://europepmc.org/article/MED/21558571)
8. [Iraki et al., 2019](https://www.mdpi.com/2075-4663/7/7/154)
9. [Helms et al., 2023](https://europepmc.org/article/PMC/PMC10620361)
10. [NHS, adultos com baixo peso](https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/advice-for-underweight-adults/)
11. [Morton et al., 2018](https://europepmc.org/article/PMC/PMC5867436)
12. [ISSN, proteína e exercício, 2017](https://europepmc.org/article/PMC/PMC5477153)
13. [Proteína: RDA e AMDR](https://europepmc.org/article/PMC/PMC5347101)
14. [Weijs, 2024](https://pure.amsterdamumc.nl/ws/files/142148308/Protein-requirement-in-obesity.pdf)
15. [EFSA, 2010](https://www.efsa.europa.eu/en/press/news/nda100326)
16. [Hall et al., 2011](https://pmc.ncbi.nlm.nih.gov/articles/PMC3880593/)
17. [Byrne et al., 2012](https://europepmc.org/article/MED/22825659)
18. [Benito et al., 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7068252/)
19. [UNSW, sobre Hagstrom et al., 2020](https://www.unsw.edu.au/newsroom/news/2019/12/workout-frequency-the-most-important-factor-in-strength-gains-fo)
20. [AHA/ACC/TOS, 2013](https://omfellowship.org/wp-content/uploads/2018/12/2013-AHA-ACC-TOS-Guideline-for-the-Management.pdf)
21. [OMS, NLIS, classificação do IMC](https://apps.who.int/nutrition/landscape/help.aspx?helpid=392)
22. [GLIM, 2019](https://www.espen.org/files/GLIM_criteria.pdf)
23. [FAO, 1994](https://www.fao.org/4/t1970e/t1970e02.htm)
24. [ESPEN, geriatria, 2019](https://ueaeprints.uea.ac.uk/67392/1/Accepted_manuscript.pdf)
25. [Tanita DC-430MA, manual](https://tanita.eu/media/pdf/products-tanita/professional/DC-430/DC-430MA%20Instruction%20Manual%20EN%20%281%29.pdf)
26. [InBody, termos](https://inbodyusa.com/blogs/inbodyblog/122001153-unpacking-body-composition-lingo/)
27. [Quinze aparelhos de bioimpedância, 2023](https://europepmc.org/article/PMC/PMC10404482)
28. [Hind et al., 2018](https://eprints.leedsbeckett.ac.uk/id/eprint/4641/1/InterpretationofDualEnergyAM_HIND.pdf)
29. [Regulamento (UE) 1169/2011, anexo II](https://www.legislation.gov.uk/eur/2011/1169/annex/II)
30. [Regulamento (UE) 1129/2011](https://www.legislation.gov.uk/eur/2011/1129/pdfs/eur_20111129_adopted_en.pdf)
31. [Open Food Facts](https://world.openfoodfacts.org/), rótulos de produtos vendidos em Portugal
32. [OMS, alimentação saudável](https://www.who.int/news-room/fact-sheets/detail/healthy-diet)
33. [WCRF, carne vermelha e processada](https://www.wcrf.org/diet-activity-and-cancer/cancer-prevention-recommendations/limit-red-and-processed-meat/)
34. [Schoenfeld, Aragon e Krieger, 2013](https://europepmc.org/article/PMC/PMC3879660)
35. [Schoenfeld et al., 2017](https://europepmc.org/article/PMC/PMC5214805)
36. [Henselmans et al., 2022](https://europepmc.org/article/PMC/PMC8878406)
37. [Aragon e Schoenfeld, 2013](https://europepmc.org/article/PMC/PMC3577439)
38. [de Oliveira et al., 2014](https://europepmc.org/article/PMC/PMC4008808)
