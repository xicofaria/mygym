# Calorias — diário alimentar

## Funcionalidade

O formulário mostra o peso da embalagem identificado pela IA separadamente da
tabela nutricional, com indicação de estimativa ou de peso desconhecido.
Uma porção só sugere o conteúdo total quando há indícios suficientes; não se
extraem pesos da explicação livre. Ao guardar/escolher um produto com embalagem
conhecida, o diário prepara 1 embalagem e calcula os gramas e nutrientes totais.
A quantidade continua ajustável e nada é consumido sem «Registar consumo».

A nova tab **Calorias** tem três áreas:

- **Diário:** data, energia consumida/meta, proteína/hidratos/lípidos, refeições,
  quantidade em g ou ml, editar/eliminar consumos e concluir/reabrir o dia.
- **Produtos:** catálogo privado, nome/marca, valores nutricionais, fotografia,
  criação/edição/arquivo, pesquisa local e consulta externa por código de barras
  ou amostras de produtos associados ao Continente, Lidl, Pingo Doce, Mercadona e Aldi em Portugal.
- **Evolução:** semana (segunda–domingo, a que abre) e mês civil; as setas andam um
  período inteiro sem mudar o dia do Diário (parâmetro `overview`); tocar num dia da
  lista abre-o no Diário. Kcal registadas, médias de kcal e de proteína dos dias terminados
  (com o número de dias), dias dentro da meta e dias em falta.

Nutrientes: kcal, proteína, hidratos de carbono, lípidos, saturados, açúcares,
fibra e sal. Campos desconhecidos mantêm-se desconhecidos; totais parciais são
identificados. Não confundir zero com ausência de informação. Num alimento com 0 kcal
(água, café), proteína, hidratos ou gorduras por indicar contam como 0 g.

## Metas e cálculos

- A pessoa define a sua meta calórica e uma margem percentual (0–30%).
  Quem não sabe que número pôr pode usar o **Nutricionista IA**, que calcula um plano e o
  aplica como meta só depois de aceite. Cálculo: [NUTRITION_PLAN.md](NUTRITION_PLAN.md).
- O mínimo é 800 kcal, também no servidor. Abaixo de 1200, o formulário pergunta antes
  de guardar («Rever meta» / «Guardar mesmo assim»). Metas antigas mais baixas
  continuam a ler-se, mas não se podem voltar a guardar. Acima de 5000, pergunta se o
  valor está em kJ e mostra a conversão, com os mesmos botões.
- As kcal somam-se em inteiros, alimento a alimento (`entryKcal`): o que está no ecrã
  dá o total da refeição, do dia e do período, e o que falta para a meta parte do
  número mostrado. A margem aparece como intervalo («Meta: 1 978 a 2 322 kcal»)
  e o formulário explica-a com a meta escrita («Com 10 %, uma meta de 2 000 aceita
  1 800 a 2 200 kcal.»).
- A margem não contorna o aviso de meta baixa: o intervalo nunca começa abaixo de 1200
  numa meta de 1200 ou mais, nem abaixo de 800 numa menor. Uma meta antiga abaixo de
  800 começa nela própria (500 com 30 % aceita 500 a 650).
- Uma meta alterada entra em vigor no dia atual em Lisboa. Não reescreve dias
  anteriores. Antes da primeira meta, os dias apresentam “Sem meta”.
- A meta pode guardar também um alvo opcional de proteína, versionado na mesma
  linha (`calorie_goals`, migração 0010). `protein_g` são sempre os gramas a
  comparar com o dia; se o alvo foi escolhido em g/kg, `protein_per_kg` guarda o
  rácio e `protein_g` o resultado com o peso conhecido ao gravar. Uma variação
  de peso posterior não altera dias passados: só uma nova gravação cria outra
  versão. Na meta diária escolhe-se gramas por dia ou g por kg. O peso
  usado é o último ponto da tendência de 7 dias de Corpo (a última pesagem, se só
  houver uma nesses dias) e aparece junto do resultado, com a data. A referência de
  1,6–2,2 g/kg é informação geral: não é aplicada nem recomendada. A nota não a
  converte em gramas com o peso atual (seriam demasiado altos para quem tem muito
  peso a perder) e sugere fazer a conta com o peso que se quer atingir.
- Um dia passado mostra a meta que vigorava nesse dia. O formulário edita sempre a
  meta atual e avisa que guardar só muda de hoje em diante.
- Só dias explicitamente terminados e dentro do intervalo contam como cumpridos.
  Um dia sem refeições não é um sucesso; ingerir abaixo da margem também não.
- Alterar/eliminar um consumo reabre o respetivo dia. Dias futuros não entram
  nas estatísticas. As médias usam só dias terminados com energia
  registada, como o relatório semanal, e dizem quantos são. Dias com um alimento sem
  valor de proteína ficam fora da média de proteína («1 dia sem proteína completa»).
- Valores guardados por 100 g **ou** 100 ml. Consumo = valor × quantidade / 100.
  Não se faz conversão implícita entre g e ml. Aceita vírgula ou ponto decimal.
- Cada consumo contém uma cópia dos valores do produto. Alterar o catálogo
  não modifica o histórico. Ao editar a quantidade do mesmo produto, usa-se a
  cópia histórica. Para aplicar um rótulo corrigido a um consumo anterior,
  eliminar esse consumo e registá-lo novamente é uma escolha explícita.

## Fotografia e IA

Reutiliza `AI_PROVIDER`, as chaves/modelos OpenAI ou OpenRouter e a quota diária
partilhada com identificação de máquinas. Não requer outra chave. Quando restam cinco
análises ou menos, o cartão e a estimativa do peso por unidade dizem quantas. Sem IA
disponível, o cartão passa a **Fotografia do produto (opcional)** e só guarda a imagem.

1. Criar produto. O formulário abre com o cartão **Não sabes os valores
   nutricionais?**, o mesmo componente (`AIPhotoPrompt`) usado na identificação
   de máquinas, com os botões Tirar fotografia e Escolher imagem.
2. Usar **Preencher com IA (permite estimativas)** (predefinido) ou **Só valores legíveis do rótulo**.
3. Na primeira fotografia, rever o aviso do fornecedor e carregar em **Analisar
   alimento**. A partir daí, cada fotografia nova é enviada logo que é escolhida.
4. Se surgirem correspondências do Open Food Facts, escolher **Usar** numa da
   lista ou **Nenhum destes — manter a análise IA**.
5. Rever os campos sugeridos, corrigir se necessário e confirmar a caixa de revisão.
6. Guardar o produto e indicar no diário a quantidade efetivamente consumida.

Depois de analisar, o cartão recolhe para uma miniatura com **Ver ou analisar**,
para que a tabela nutricional fique visível sem passar pela imagem. Ignorar o
cartão e preencher os campos à mão é sempre um caminho válido.

O consentimento fica neste dispositivo (`localStorage`, `src/lib/photo-consent.ts`),
por conta e por fornecedor: mudar de fornecedor, de conta ou de telemóvel volta a
perguntar. A partir daí, o destinatário fica escrito junto dos botões, com o aviso
completo em **Saber mais** e **Perguntar antes de enviar** para voltar atrás. Não
há envio automático ao editar um produto nem depois de a pessoa preencher campos.
O consentimento lê-se no momento do envio: retirá-lo enquanto a fotografia é
preparada impede-o. O pedido leva o fornecedor mostrado no ecrã e o servidor recusa
(409) se já for outro. Se a resposta chegar depois de se ter escrito algo, os campos
ficam como estão e aparece **Usar valores da IA**.

Escolher uma fotografia nova descarta a análise anterior — correspondências,
proveniência e a caixa de revisão — para que nunca se guarde a tabela de uma
imagem com a fotografia de outra. Escolher a fotografia leva o ecrã até ao aviso e ao
botão de analisar; um erro da análise aparece junto dele, não no fim do formulário. O aviso antes de analisar diz
que a foto é enviada à IA e que as próximas seguem logo que são escolhidas; não
menciona a pesquisa no Open Food Facts.

O modo rótulo pede apenas dados legíveis e admite ausência de correspondência.
Se a foto só mostrar a frente da embalagem, pode pedir uma foto da tabela.
O modo estimativa é explicitamente aproximado: a imagem não revela, de forma
fiável, quantidade, receita, óleos adicionados ou preparação. As estimativas
permanecem identificadas no diário. A proveniência segue o que o modelo declarou, não
o modo pedido: sem nutrientes estimados e com base lida do rótulo fica «Lido do
rótulo»; caso contrário, «Estimativa IA». Nunca guardar automaticamente sugestões.

### Correspondência com produtos reais

Cada análise devolve também uma identificação opcional: código de barras apenas
se os dígitos estiverem impressos e legíveis (fotos frontais normalmente não
têm; o prompt proíbe inventar dígitos e dígitos inválidos ficam `null` no
servidor), além do nome e da marca identificados. O servidor tenta resolver no
Open Food Facts: primeiro por código de barras exato, depois por pesquisa
textual com ordenação difusa tolerante a typos e a nomes noutras línguas.
Devolve até três correspondências validadas, sempre para ação explícita
(**Usar**); cada linha mostra fotografia, marca, kcal e peso de embalagem
quando existem, para facilitar a confirmação na embalagem física. Descartar a
lista mantém os valores da análise IA. Escolher uma correspondência aplica a
fonte `openfoodfacts` com a atribuição ODbL/CC BY-SA já usada na consulta
manual; a origem mantém-se mesmo que a fotografia local seja removida depois.
A resolução no catálogo não consome quota de IA e limita a pesquisa ao orçamento
restante da análise (alvo de ~125 s, antes dos 130 s do browser e dos 150 s da
rota); uma indisponibilidade devolve `candidates: []` sem falhar a análise.

Experiências reais autorizadas (setembro de 2026, descritas em [arquivo de validação](archive/VALIDATION_2026-09.md)):
a chamada combinada (identificação + rótulo) não degradou a identificação —
nenhum código de barras inventado, marca correta em todas as fotos de teste,
estimativas sempre marcadas. As estimativas a partir de fotos frontais variaram
0–7% entre chamadas: uma correspondência no catálogo não comprova que os dados
correspondem ao rótulo atual, por isso a revisão na embalagem continua
obrigatória. O backend de pesquisa do Open Food Facts devolveu HTTP 503 em
cerca de metade das consultas, com ordenações instáveis e entradas repetidas;
por isso a pesquisa tem tentativas curtas, falha em silêncio e deduplicação
apenas por código de produto (ignorando zeros à esquerda, UPC-12 e EAN-13) — embalagens diferentes do mesmo nome (ex.: 200 g
e 300 g) ficam todas visíveis, porque o peso distingue o diário. A lista é
sempre decidida pela pessoa: uma correspondência errada no topo não se torna
produto guardado sem revisão.

### Tabela, embalagem e quantidade consumida

- Dois botões explícitos, como no registo de treinos: **Tirar fotografia**
  (abre a câmara traseira no telemóvel) e **Escolher imagem** (galeria ou
  ficheiros). No desktop, tirar fotografias depende do dispositivo e das
  permissões do browser; não se promete captura nativa no desktop.
- A tabela tem gorduras (lípidos), saturados, proteína, hidratos, açúcares, fibra e
  sal em gramas, e energia em kcal. Cada campo estimado tem um aviso próprio.
- O prompt transcreve a coluna identificada com base estruturada (quantidade,
  unidade e origem), sem normalizar. O servidor converte os nutrientes para 100
  g/ml. Havendo duas colunas, prefere a de 100 g/ml. Converte kJ para kcal e
  identifica estimativas, sem inventar zeros ou resolver macros por subtração.
- O formulário aceita 100 g/ml, uma porção, embalagem inteira ou outra quantidade.
  Por exemplo, 95 kcal por embalagem de 125 g são guardadas como 76 kcal/100 g.
  A referência fica nos detalhes JSON; produtos antigos continuam por 100.
  Ao alterar uma base preenchida, escolher manter os números e corrigir a base
  ou converter para a nova quantidade. Não há conversão automática entre g e ml.
- «No rótulo, os valores são por…» apresenta 100 g ou 100 ml, conforme a unidade,
  e pede peso/volume da porção, conteúdo da embalagem ou quantidade no rótulo.
  Com nutrientes vazios, uma quantidade válida aplica-se diretamente, sem botão
  «Aplicar base». Quantidades incompletas/inválidas bloqueiam guardar e recebem foco.
  Com nutrientes preenchidos (incluindo zero), a alteração fica identificada como
  pendente: escolher «Converter os valores», «Manter os números do rótulo» ou
  «Cancelar alteração». Exemplos com as kcal existentes explicam cada resultado.
  Cancelar conserva os valores; aplicar limpa erros associados à referência anterior.
- Sem base identificável, a IA em modo estimativa propõe 100 g, com aviso de
  suposição e revisão obrigatória (100 ml apenas com evidência volumétrica).
  Valores legíveis por porção sem o peso dessa porção não são reinterpretados
  como sendo por 100 g: é pedido o peso/nova fotografia. O modo só rótulo não
  aceita bases assumidas.
- Conteúdo da embalagem e peso de uma unidade são detalhes de conversão no diário,
  não campos gerais pedidos ao criar/editar um produto. A exceção é a quantidade
  necessária para definir a base nutricional; «Embalagem inteira» também fornece
  o conteúdo dessa embalagem. Unidades e Embalagens estão
  sempre disponíveis, mesmo nos produtos antigos sem esses pesos.
  A IA pode sugerir valores com indícios suficientes, sempre marcados se estimados;
  uma embalagem sem escala/peso/formato identificável fica com peso desconhecido.
- Se as calorias diferirem mais de 30 % e 40 kcal (por 100 g/ml) de 4×proteína +
  4×hidratos + 9×gorduras, o formulário avisa que podem ser kJ, sem impedir de guardar.
  A fibra pode ou não estar contada; sem os três macros não se compara.
- No diário pode-se indicar g/ml, unidades (ex.: 20 amendoins), embalagens (ex.:
  0,5) ou, se o rótulo foi lido por porção, **porções**: o peso é o do rótulo e não
  se edita ali. Um produto com porção abre em porções; senão, com embalagem, abre em
  embalagens. A conversão usa os pesos revistos do produto e mostra kcal e nutrientes
  antes de guardar. Pesar é mais preciso do que usar um peso médio por unidade.
- Quando falta peso de uma unidade, a ação explícita **Estimar peso por unidade
  com IA** usa apenas nome, marca e tabela desse produto, obtidos no servidor
  para a conta autenticada. Não envia fotografia nem refeições do diário.
  Respeita fornecedor/modelo/quota existentes e pode devolver desconhecido.
- É possível ajustar o peso diretamente no diário, distinguindo pesado de
  aproximado. Uma quantidade que não se pode guardar diz porquê junto do campo, com o
  máximo que cabe (10 000 g/ml por registo). Só ao registar o consumo se guarda a conversão para reutilizar.
  Cancelar/simular uma quantidade não altera produtos. O servidor recalcula a
  quantidade efetiva; editar um consumo não reescreve outros nem o catálogo.
- O histórico mantém os pesos e nutrientes originais. As unidades só aparecem
  no histórico quando o consumo foi registado assim.
  Ao editar explicitamente a conversão de um consumo, apenas esse registo muda;
  os nutrientes por 100 g/ml continuam a ser os do snapshot original.
- `OPENROUTER_VISION_MODEL=z-ai/glm-5.3-flash` tem um adaptador JSON explícito
  com validação Zod no servidor. A [ficha OpenRouter](https://openrouter.ai/z-ai/glm-5.3-flash)
  consultada em 2026-09-06 anuncia visão e JSON sem enforcement de JSON Schema.
  Os outros modelos mantêm o contrato estrito anterior. Os testes automáticos não
  usam chaves; houve um teste real separado, autorizado, descrito em [arquivo de validação](archive/VALIDATION_2026-09.md).
- O GLM usa `reasoning.effort=max`, orçamento de saída de 8000 tokens para alimentos
  e timeout de 120 s. O browser aguarda até 130 s e a rota permite 150 s.
  O estado de espera tem tempo decorrido, animação respeitando movimento reduzido
  e cancelamento; não representa percentagens nem expõe o raciocínio do modelo.
  Cancelar conserva foto/campos, mas uma chamada já enviada pode ser cobrada.
  Vercel deve permitir esta duração (Fluid Compute ou plano compatível).

## Fotografias privadas

- Originais JPEG/PNG/WebP até 20 MB. HEIC ainda não é suportado.
- A imagem para análise tem até 1280 px / 1 MiB. A miniatura guardada tem até
  512 px / 140 KB no browser, com limite servidor de 160 KB descodificados.
- O re-encode remove EXIF. Ao guardar o produto, a miniatura JPEG fica na DB
  privada; não é publicada no Open Food Facts nem numa loja.
- A rota `/api/calories/photos/[id]` exige a conta proprietária e usa no-store.
  A outra conta não tem acesso. O service worker não guarda estas rotas.
- Remover fotografia e guardar apaga-a do produto; arquivar o produto também
  apaga a fotografia guardada. Cópias de segurança seguem a retenção da DB.
- Imagens provenientes do Open Food Facts mantêm URL e atribuição, sem download
  pela app; o browser contacta images.openfoodfacts.org ao apresentá-las.

Guardar pequenas miniaturas na DB evita exigir uma conta de armazenamento extra
para esta app privada de duas pessoas. Para grande volume de fotografias, migrar
para object storage privado, com URLs temporários e política de retenção.

## Pesquisa e fontes

Foram consultadas fontes primárias em 2026-09-05:

- [Continente: leitura do semáforo e bases por porção/100 g/ml](https://missao.continente.pt/alimentacao/semaforo-nutricional).
- [Lidl: rotulagem e alimentação consciente](https://institucional.lidl.pt/sustentabilidade/promover-a-saude/alimentacao-consciente).
- [Open Food Facts: API, limites e uso](https://openfoodfacts.github.io/openfoodfacts-server/api/).
- [Consulta de produto por código](https://openfoodfacts.github.io/documentation/docs/Product-Opener/v2/products/get-product-by-code/).
- [Pesquisa por tags de loja/país](https://openfoodfacts.github.io/documentation/docs/Product-Opener/v2/search/get-search/).
- Pesquisa textual de produtos pelo endpoint histórico `cgi/search.pl` no mesmo
  anfitrião fixo, usada porque `/api/v2/search` esteve repetidamente
  indisponível durante a validação real.
- [Licenças dos dados e fotografias](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/tutorials/license-be-on-the-legal-side/).
- [Visão na API OpenAI](https://developers.openai.com/api/docs/guides/images-vision).

A integração escolhe Open Food Facts para produtos reais com origem identificável,
em vez de copiar indiscriminadamente fotografias das lojas. Não é um catálogo
oficial/completo/atualizado destas cinco lojas. Os nomes, unidades, receitas e
rótulos devem ser confirmados na embalagem. As amostras de loja não são pesquisa
integral: o código de barras é a identificação mais específica implementada.

Dados Open Food Facts: ODbL; fotografias: CC BY-SA, com links de origem na UI.
O adaptador descarta produtos sem kcal válidas, conserva nutrientes em falta,
converte kJ em kcal quando necessário, arredonda (kcal sem decimais, restantes a
duas; menos de 0,5 kcal mantém as décimas, porque 0 kcal significa macros a zero), usa ml quando a tabela, a embalagem ou a porção o indicam, e admite que os resultados possam estar
desatualizados. Consulta apenas hosts fixos, com User-Agent identificável e timeout.
Limite local: 4 consultas por minuto/conta. Não há chamadas externas a cada tecla.

**Verificação real:** a consulta pública de teste devolveu HTTP 503 / página
temporariamente indisponível do Open Food Facts, tanto em `/api/v2/search` como
em parte das pesquisas textuais; a busca por texto no endpoint histórico
funcionou com falhas intermitentes. O fallback manual e o fallback de análise
IA foram mantidos, e a pesquisa textual falha em silêncio. Não se afirma que os
testes simulados validam disponibilidade real, imagens atuais das lojas ou a
precisão visual da IA.

## Alimentos base

`src/lib/base-foods.ts` tem 831 alimentos comuns, só de leitura e iguais para todas as
contas, com valores por 100 g de parte edível. Aparecem em **Alimentos comuns** ao
pesquisar em «Adicionar comida», mesmo sem produtos próprios. Há dois grupos:

- 117 em `base-food-list.ts`, com alergénios revistos: são os únicos que podem entrar num
  plano alimentar. Na pesquisa aparecem primeiro.
- 714 em `diary-food-list.ts`, só para pesquisar e registar. Ninguém reviu os seus alergénios.
  Para um deles passar a entrar no plano, muda de ficheiro e ganha uma linha em
  `meal-food-traits.ts`.

A pesquisa aceita plurais e mostra primeiro o próprio alimento, depois as suas variedades e no
fim os substitutos vegetais. Mostra os primeiros 20 alimentos comuns; «Ver mais» mostra os
restantes.

- Escolher um prepara 1 porção habitual («1 pão, 50 g»); pode mudar-se o número de
  porções ou registar em gramas. Fechar sem registar não guarda nada.
- Ao registar, a app envia só o identificador do alimento. O servidor cria o produto
  privado da conta, ou usa o que já existe, na mesma transação do consumo. Daí em
  diante está em «Os teus produtos» e deixa de aparecer nos comuns.
- O produto guarda o identificador em `details.baseFood`. Editá-lo retira essa marca:
  passa a ser só da pessoa, e o alimento original volta aos comuns. O mesmo acontece
  ao arquivá-lo.
- Os alimentos com energia calculada aparecem com «estimativa».

- **Fonte:** tabela [CIQUAL 2020](https://doi.org/10.5281/zenodo.4770202) da Anses
  (França), ficheiro `Table Ciqual 2020_ENG_2020 07 07.xls`, consultado em 2026-12-24.
  Citação pedida: «Anses. 2020. Ciqual French food composition table.»
- **Licença:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) no depósito da
  Anses no Zenodo; [Licence Ouverte](https://www.data.gouv.fr/datasets/table-de-composition-nutritionnelle-des-aliments-ciqual-2020)
  no data.gouv.fr. Permitem redistribuir com indicação da fonte, que está em
  [CREDITOS.txt](../CREDITOS.txt) e, por decisão do dono, não aparece na app.
  Alterações nossas: seleção, nomes em português e as regras abaixo.
- **Versão:** a Anses publicou a CIQUAL 2025, que substitui esta. O repositório
  oficial estava em manutenção na data da consulta e não foi possível confirmar a
  licença nem descarregar os dados; fica por atualizar.
- **Edição mais recente:** os valores do pão sem glúten e das tortitas de arroz e de milho foram
  lidos em <https://ciqual.anses.fr> a 2026-12-27 e estão em `base-food-nutrients-newer.json`; o gerador não lhes toca.
- **Outras fontes:** as condições da tabela portuguesa (INSA/PortFIR) não puderam ser
  confirmadas (sítio inacessível), por isso não foi usada. A USDA FoodData Central é
  CC0, mas os hidratos incluem a fibra, ao contrário dos rótulos europeus.

O que é da fonte está em `base-food-nutrients.json`, com o código e o nome originais:

- energia do Regulamento (UE) 1169/2011, proteína N × 6,25, hidratos sem fibra e sal já
  em gramas (não se converte sódio);
- «-» é desconhecido (`null`); «traces» é 0; «< x» é 0 só até 0,5 g (0,1 g nos
  saturados e 0,013 g no sal) e desconhecido acima disso;
- quando a fonte não indica a energia por faltarem polióis ou ácidos orgânicos,
  calcula-se com os fatores publicados pela própria CIQUAL e marca-se `kcalCalculated`.

O que é escolha nossa está em `base-food-list.ts`: nomes, sinónimos e porções caseiras,
que são pesos aproximados. A CIQUAL não dá densidades, por isso as bebidas também
estão em gramas.

Os nomes são os que se dizem à mesa ou no supermercado, sem vírgulas. «Cozido»,
«grelhado», «assado» ou «cru» só ficam quando mudam o peso ou as kcal: arroz, massa,
batata, leguminosas secas, carne e peixe. O que o nome não diz e a fonte mediu:

| Nome na app | O que a fonte mediu |
| --- | --- |
| Atum ao natural, Atum em óleo, Sardinhas em azeite, Milho doce | de lata, sem o líquido; o óleo do atum é de girassol |
| Peito de frango grelhado | sem pele, cozinhado, sem indicar como |
| Bife de peru grelhado | assado no forno |
| Pescada cozida | estufada: tem um pouco mais de gordura do que a cozida em água |
| Sardinhas assadas | grelhadas |
| Frango assado | com pele; sem ela tem menos kcal |
| Lombo de porco assado | porco assado, sem indicar a peça; tem 4,3 g de gordura por 100 g |
| Carne picada magra de vaca | 10% de gordura, antes de cozinhar |
| Pão de centeio | centeio e trigo |
| Ovo, Clara de ovo | crus; o ovo cozido tem quase as mesmas kcal |
| Brócolos, Couve, Espinafres, Curgete, Abóbora, Feijão-verde, Ervilhas, Favas | cozidos |
| Uvas | brancas |
| Puré de batata | com leite e manteiga |
| Refrigerante de cola com açúcar | cola comum, sem marca |

Um produto já registado mantém o nome com que foi guardado.

Para regenerar os nutrientes depois de mudar a lista:

```bash
soffice --headless --convert-to csv "Table Ciqual 2020_ENG_2020 07 07.xls"
node --import tsx scripts/generate-base-foods.ts "Table Ciqual 2020_ENG_2020 07 07.csv"
```

## Migração e validação

Aplicar `npm run db:migrate` antes de iniciar a versão. A migração 0003 acrescenta
`food_products`, `food_entries`, `calorie_goals` e `food_days`, sem alterar tabelas
de treino ou apagar dados. Fazer backup antes de migrar produção; não correr seed
para obter a funcionalidade.

A migração aditiva 0004 acrescenta `food_products.details` com default vazio;
produtos e snapshots antigos continuam válidos. O hook de produção já existente
no projeto aplica migrações no deploy Vercel de produção; esta tarefa não faz deploy.

- Unitários: porções decimais, valores desconhecidos, metas históricas, margens,
  semanas/meses, fontes/URLs, ambos os adaptadores de IA, barcode opcional com
  repetição única de JSON malformado e pesquisa/ordenação/deduplicação de
  correspondências do catálogo.
- E2E: diário e metas, snapshots imutáveis, fotos privadas, separação entre contas,
  edição/eliminação, períodos, confirmação de IA/importação, escolha ou descarte
  explícito de correspondências após análise e chave ausente.
- Testes de IA e catálogo externo usam mocks e não têm custos de inferência.
- O teste real com chave temporária confirmou um rótulo sintético e uma estimativa,
  não precisão geral. Falta validar fotografias representativas, captura nativa
  iPhone/Android/PWA e disponibilidade do Open Food Facts no alojamento.

O formulário mantém os campos se uma gravação falhar enquanto estiver aberto.
O editor de produto também se mantém montado ao alternar Diário/Produtos/Evolução;
tocar novamente em Produtos não o fecha. Cancelar alterações e navegar por um
link para outra página pedem confirmação de descarte; recarregar usa o aviso
nativo do browser quando há alterações. Estes avisos não garantem recuperação
se o sistema terminar o browser. Uma gravação bem-sucedida limpa a marca de edição.
Sem meta, o resumo tem «Definir a minha meta», que abre e foca a configuração; com
meta, a configuração está em «Alterar meta», ao fundo do diário.
Esta versão não promete fila de gravação offline nem rascunhos nutricionais
persistentes depois de fechar/navegar: não confundir com os rascunhos de treino.

A validação de produtos identifica cada nutriente inválido junto do campo,
explica os limites do schema e foca o primeiro erro, sem limpar os outros valores.
No diário, cada alimento é uma linha (nome, quantidade e kcal). Tocar nela abre
«Editar consumo», com os nutrientes e «Eliminar». Editar um consumo abre a folha com o foco no título «Editar consumo»; guardar ou fechar
devolve o foco ao consumo de origem. Falhar a gravação mantém o formulário aberto.

## Continuidade e repetição

«Novo produto» abre o formulário diretamente, com o foco no nome. O próprio
formulário começa pelo cartão de fotografia, pelo que não existe um passo intermédio a
escolher o método: seria um clique a mais para uma decisão que não ramifica.
Guardar mantém o catálogo. «Código de barras», ao lado, abre ali mesmo o campo da consulta.
Tocar num produto mostra «Adicionar ao diário», «Editar» e «Arquivar».
Criar a partir do diário mantém o dia/refeição e regressa à quantidade, sem criar
um consumo automaticamente. A pesquisa local só aparece com produtos no catálogo;
catálogo vazio explica como criar o primeiro e pesquisa sem correspondências
mantém o termo e propõe criar. «Procurar por loja» fica recolhido no fim:
mostra exemplos do Open Food Facts, não o catálogo completo da loja, com a licença.

«Terminei o dia» fica junto do resumo; depois lê-se «Dia terminado · Reabrir».
Se a energia ficar abaixo de metade da meta, a confirmação pergunta se faltam
refeições; não bloqueia nada.

**+ Adicionar comida** (no diário e no cartão «Hoje» do painel, `/calories?add=1`)
abre uma folha com a refeição já escolhida: hoje pela hora de Lisboa (até às 11 h,
15 h e 19 h; depois, jantar), num dia passado a primeira refeição vazia. A escolha da
pessoa mantém-se enquanto a sugestão não mudar.

- **Frequentes:** até seis hábitos (alimento + quantidade), ordenados por uso e
  proximidade no tempo, iguais em qualquer dia consultado. Um toque regista e mostra
  «Anular» durante 10 s. Usa os valores atuais do produto; se estiver arquivado, os
  do último consumo. Anular apaga só esse registo e volta a concluir o dia, se o
  registo o tinha reaberto.
- **Os teus produtos** e **Alimentos comuns** (ao pesquisar): escolher abre a quantidade. Escape, o gesto de voltar e o X
  fecham a folha e, se já se escreveu algo, pedem confirmação.

Uma app deixada aberta de um dia para o outro passa para o dia novo ao voltar a ela ou
ao abrir a folha. Se havia um consumo a meio, fica no dia em que começou; a folha e o
aviso indicam a data sempre que não é a de hoje. Editar nunca muda o dia do consumo.
Um registo que não se consegue ler fica fora dos totais e o ecrã diz quantos são.

As setas junto da data mudam de dia; não se avança para além de hoje, e fora de hoje
aparece «Hoje» para voltar. Se a ligação
cair depois de o servidor gravar, repetir o toque pode duplicar o registo: não há
chave de idempotência. Os testes de IA usam respostas simuladas,
não demonstram precisão de leitura de rótulos reais.
