ALTER TABLE `exercises` ADD `description` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `workouts` ADD `title` text;
--> statement-breakpoint
CREATE TABLE `__base_additions` (`name` text, `muscle_group` text, `secondary_muscle_group` text, `aliases` text, `equipment` text, `measure` text);
--> statement-breakpoint
INSERT INTO `__base_additions` VALUES
('Fundos na máquina', 'Tríceps', 'Peito', 'Máquina de fundos, Dip machine, Seated dip machine', 'Máquina', 'load'),
('Peso morto romeno com halteres', 'Pernas', 'Glúteos', 'Romeno com halteres, Dumbbell Romanian deadlift, Dumbbell RDL', 'Halteres', 'load'),
('Peso morto sumo', 'Pernas', 'Glúteos', 'Sumo deadlift', 'Barra', 'load'),
('Agachamento frontal', 'Pernas', 'Glúteos', 'Agachamento com barra à frente, Front squat', 'Barra', 'load'),
('Hip thrust na máquina', 'Glúteos', 'Pernas', 'Elevação da anca na máquina, Hip thrust machine, Glute drive', 'Máquina', 'load'),
('Elevação lateral na polia', 'Ombros', NULL, 'Elevações laterais na polia, Cable lateral raise', 'Polia / cabo', 'load'),
('Curl inclinado com halteres', 'Bíceps', 'Antebraço', 'Curl no banco inclinado, Incline dumbbell curl, Incline curl', 'Halteres', 'load'),
('Gémeos na prensa', 'Gémeos', NULL, 'Elevação de gémeos na prensa, Calf press', 'Máquina', 'load'),
('Prancha lateral', 'Abdominais', NULL, 'Side plank', 'Peso corporal', 'time'),
('Roda abdominal', 'Abdominais', NULL, 'Rolo abdominal, Ab wheel, Ab wheel rollout, Ab roller', 'Outro', 'reps'),
('Subida ao banco', 'Pernas', 'Glúteos', 'Subidas ao banco, Subida ao caixote, Step up', 'Halteres', 'load'),
('Supino declinado', 'Peito', 'Tríceps', 'Supino declinado com barra, Decline bench press', 'Barra', 'load'),
('Remada invertida', 'Dorsal', 'Bíceps', 'Remada australiana, Inverted row', 'Peso corporal', 'reps'),
('Caminhada', 'Cardio', NULL, 'Caminhada ao ar livre, Caminhada na rua, Walking', '', 'cardio'),
('Corrida', 'Cardio', NULL, 'Corrida ao ar livre, Corrida na rua, Jogging, Running', '', 'cardio'),
('Aula de grupo', 'Cardio', NULL, 'Aulas de grupo, Group class, Fitness class', '', 'cardio');
--> statement-breakpoint
-- As in 0011: a legacy common entry already named like one of these stands in
-- for it under its own name, and only what it is missing is filled in. How it is
-- measured changes only while nobody has logged a set of it.
UPDATE `exercises` SET
  `muscle_group` = CASE WHEN coalesce(`exercises`.`muscle_group`, '') = '' THEN c.`muscle_group` ELSE `exercises`.`muscle_group` END,
  `secondary_muscle_group` = coalesce(`exercises`.`secondary_muscle_group`, c.`secondary_muscle_group`),
  `aliases` = CASE WHEN `exercises`.`aliases` <> '' THEN `exercises`.`aliases` WHEN `exercises`.`name` = c.`name` THEN c.`aliases` ELSE c.`name` || ', ' || c.`aliases` END,
  `equipment` = CASE WHEN `exercises`.`equipment` = '' THEN c.`equipment` ELSE `exercises`.`equipment` END,
  `measure` = CASE WHEN EXISTS (SELECT 1 FROM `sets` s WHERE s.`exercise_id` = `exercises`.`id`) THEN `exercises`.`measure` ELSE c.`measure` END
FROM `__base_additions` c
WHERE `exercises`.`user_id` IS NULL
  AND instr(lower(', ' || c.`name` || ', ' || c.`aliases` || ', '), lower(', ' || `exercises`.`name` || ', ')) > 0;
--> statement-breakpoint
INSERT INTO `exercises` (`name`, `muscle_group`, `secondary_muscle_group`, `aliases`, `equipment`, `measure`)
SELECT c.`name`, c.`muscle_group`, c.`secondary_muscle_group`, c.`aliases`, c.`equipment`, c.`measure`
FROM `__base_additions` c
WHERE NOT EXISTS (
  SELECT 1 FROM `exercises` e
  WHERE e.`user_id` IS NULL
    AND instr(lower(', ' || c.`name` || ', ' || c.`aliases` || ', '), lower(', ' || e.`name` || ', ')) > 0
);
--> statement-breakpoint
DROP TABLE `__base_additions`;
--> statement-breakpoint
-- Hips and knees move the load; the lower back only holds it. Only the group 0011
-- gave is replaced, never one that somebody typed.
UPDATE `exercises` SET `muscle_group` = 'Pernas', `secondary_muscle_group` = 'Lombar'
WHERE `user_id` IS NULL AND `name` = 'Peso morto'
  AND `muscle_group` = 'Lombar' AND `secondary_muscle_group` = 'Glúteos';
--> statement-breakpoint
UPDATE `exercises` SET `muscle_group` = 'Dorsal', `secondary_muscle_group` = 'Ombros'
WHERE `user_id` IS NULL AND `name` = 'Encolhimento de ombros'
  AND `muscle_group` = 'Ombros' AND `secondary_muscle_group` IS NULL;
--> statement-breakpoint
-- Entries the first users added to the common catalogue by the name on the machine,
-- before exercises had an owner. Names, groups and equipment somebody typed stay.
CREATE TABLE `__legacy_entries` (`name` text, `muscle_group` text, `secondary_muscle_group` text, `aliases` text, `equipment` text, `description` text);
--> statement-breakpoint
INSERT INTO `__legacy_entries` VALUES
('Supino Reto 2', 'Peito', 'Tríceps', 'Supino reto', '', 'Deitado num banco plano, empurras o peso para cima a partir do peito. Trabalha o peito e os tríceps.'),
('Hack slide 603', 'Pernas', 'Glúteos', 'Máquina hack, Hack na máquina, Hack slide', 'Máquina', 'Encostado ao apoio inclinado, dobras os joelhos para descer e empurras com os pés. Trabalha sobretudo a frente das coxas.'),
('Hip Abductor', 'Glúteos', NULL, 'Abdução na máquina, Hip abductor machine', 'Máquina', 'Sentado na máquina, afastas os joelhos contra os apoios. Trabalha a parte de fora dos glúteos.'),
('Pulldown', 'Dorsal', 'Bíceps', 'Puxada vertical, Puxada para baixo, Pulldown machine', 'Máquina', 'Sentado, puxas a pega de cima até ao peito. Trabalha as costas e os bíceps.'),
('Rameur assis', 'Dorsal', 'Bíceps', 'Remada sentada com apoio, Seated row', 'Máquina', 'Sentado, puxas as pegas até à barriga, com as costas direitas. Trabalha as costas e os bíceps.'),
('Iso Lateral Row', 'Dorsal', 'Bíceps', 'Remada de braços independentes, Remada iso-lateral, Iso-lateral row machine', 'Máquina', 'Sentado na máquina, puxas as pegas até ao tronco; cada braço move-se sozinho. Trabalha as costas e os bíceps.'),
('Nitro Pullover', 'Dorsal', NULL, 'Pullover na máquina, Pullover machine', 'Máquina', 'Sentado na máquina, levas os braços de cima da cabeça até à barriga. Trabalha as costas.'),
('Arm Curl', 'Bíceps', 'Antebraço', 'Curl na máquina, Curl de bíceps na máquina, Machine curl, Biceps curl machine', 'Máquina', 'Com os braços apoiados na máquina, dobras os cotovelos para puxar as pegas. Trabalha os bíceps.'),
('Seated Bicep', 'Bíceps', 'Antebraço', 'Bíceps sentado, Curl de bíceps sentado, Seated biceps curl', 'Máquina', 'Sentado, dobras os cotovelos para levar o peso até aos ombros. Trabalha os bíceps.');
--> statement-breakpoint
UPDATE `exercises` SET
  `muscle_group` = CASE WHEN coalesce(`exercises`.`muscle_group`, '') = '' THEN l.`muscle_group` ELSE `exercises`.`muscle_group` END,
  `secondary_muscle_group` = coalesce(`exercises`.`secondary_muscle_group`, l.`secondary_muscle_group`),
  `aliases` = CASE WHEN `exercises`.`aliases` = '' THEN l.`aliases` ELSE `exercises`.`aliases` END,
  `equipment` = CASE WHEN `exercises`.`equipment` = '' THEN l.`equipment` ELSE `exercises`.`equipment` END,
  `description` = CASE WHEN `exercises`.`description` = '' THEN l.`description` ELSE `exercises`.`description` END
FROM `__legacy_entries` l
WHERE `exercises`.`user_id` IS NULL AND `exercises`.`name` = l.`name`;
--> statement-breakpoint
DROP TABLE `__legacy_entries`;
--> statement-breakpoint
CREATE TABLE `__base_descriptions` (`name` text, `description` text);
--> statement-breakpoint
INSERT INTO `__base_descriptions` VALUES
('Supino com barra', 'Deitado no banco, desces a barra até ao peito e empurras para cima. Trabalha o peito e os tríceps.'),
('Supino inclinado com halteres', 'Num banco inclinado, empurras os halteres para cima. Trabalha sobretudo a parte de cima do peito.'),
('Agachamento com barra', 'Com a barra nas costas, dobras os joelhos e a anca como para te sentares e voltas a subir. Trabalha pernas e glúteos.'),
('Prensa de pernas', 'Sentado na máquina, empurras a plataforma com os pés, sem esticar os joelhos à força. Trabalha pernas e glúteos.'),
('Peso morto romeno', 'De joelhos ligeiramente dobrados e costas direitas, levas a anca para trás e desces a barra. Trabalha a parte de trás das coxas.'),
('Peso morto', 'Levantas a barra do chão até ficares de pé, com as costas direitas. Trabalha as pernas, os glúteos e a zona lombar.'),
('Remada com barra', 'Com o tronco inclinado e as costas direitas, puxas a barra até à barriga. Trabalha as costas.'),
('Elevações na barra', 'Pendurado na barra, puxas o corpo até o queixo passar a barra. Trabalha as costas e os bíceps.'),
('Puxada à frente', 'Sentado, puxas a barra de cima até ao peito. Trabalha as costas.'),
('Press militar', 'De pé, empurras a barra dos ombros até esticar os braços em cima. Trabalha os ombros e os tríceps.'),
('Elevação lateral com halteres', 'De pé, levantas os halteres para os lados até à altura dos ombros. Trabalha os ombros.'),
('Curl de bíceps com halteres', 'De pé, dobras os cotovelos para levar os halteres aos ombros, sem balançar. Trabalha os bíceps.'),
('Extensão de tríceps na polia', 'Com os cotovelos junto ao corpo, empurras a barra para baixo até esticar os braços. Trabalha os tríceps.'),
('Prancha', 'Apoiado nos antebraços e nos pés, manténs o corpo direito sem deixar cair a anca. Trabalha os abdominais.'),
('Supino inclinado com barra', 'Num banco inclinado, desces a barra até ao cimo do peito e empurras. Trabalha sobretudo a parte de cima do peito.'),
('Supino com halteres', 'Deitado no banco, com um halter em cada mão, desces até ao lado do peito e empurras para cima. Trabalha o peito e os tríceps.'),
('Press de peito na máquina', 'Sentado, empurras as pegas para a frente até esticar os braços. Trabalha o peito e os tríceps.'),
('Peck deck', 'Sentado na máquina, juntas os braços à frente do peito como num abraço. Trabalha o peito.'),
('Aberturas com halteres', 'Deitado no banco, abres os braços quase esticados e voltas a juntá-los em cima. Trabalha o peito.'),
('Aberturas na polia', 'De pé entre as polias, puxas as pegas até juntares as mãos à frente do corpo. Trabalha o peito.'),
('Flexões de braços', 'De mãos no chão e corpo direito, desces o peito e empurras para cima. Trabalha o peito e os tríceps.'),
('Fundos nas paralelas', 'Apoiado nas barras, dobras os cotovelos até os ombros ficarem à altura deles e voltas a subir. Trabalha o peito e os tríceps.'),
('Remada baixa na polia', 'Sentado, puxas a pega até à barriga com as costas direitas. Trabalha as costas.'),
('Remada na máquina', 'Sentado na máquina, puxas as pegas para ti, levando os cotovelos para trás. Trabalha as costas.'),
('Remada unilateral com halter', 'Com uma mão apoiada no banco, puxas o halter até à cintura. Trabalha um lado das costas de cada vez.'),
('Remada em T', 'Com o tronco inclinado, puxas para o peito uma barra presa ao chão numa ponta. Trabalha as costas.'),
('Pullover na polia', 'De pé, com os braços quase esticados, puxas a barra de cima até às coxas. Trabalha as costas.'),
('Extensão lombar', 'Com a anca apoiada no banco, desces o tronco e sobes até o corpo ficar direito. Trabalha a zona lombar e os glúteos.'),
('Press de ombros com halteres', 'Sentado ou de pé, empurras os halteres dos ombros até esticar os braços em cima. Trabalha os ombros.'),
('Press de ombros na máquina', 'Sentado, empurras as pegas para cima até esticar os braços. Trabalha os ombros e os tríceps.'),
('Elevação lateral na máquina', 'Sentado ou de pé, empurras os apoios para os lados com os braços até à altura dos ombros. Trabalha os ombros.'),
('Elevação frontal', 'De pé, levantas os halteres à tua frente até à altura dos ombros. Trabalha a parte da frente dos ombros.'),
('Aberturas invertidas na máquina', 'Virado para o encosto, abres os braços para trás. Trabalha a parte de trás dos ombros.'),
('Face pull', 'Na polia, puxas a corda até à cara com os cotovelos altos e abertos. Trabalha a parte de trás dos ombros.'),
('Encolhimento de ombros', 'De pé, com um halter em cada mão, sobes os ombros em direção às orelhas. Trabalha o trapézio, no cimo das costas.'),
('Agachamento hack', 'Encostado ao apoio da máquina, dobras os joelhos para descer e empurras com os pés. Trabalha sobretudo a frente das coxas.'),
('Agachamento no multipower', 'Agachas com a barra presa a calhas, que a guiam para cima e para baixo. Trabalha pernas e glúteos.'),
('Agachamento goblet', 'Agachas com um halter seguro junto ao peito. Trabalha pernas e glúteos.'),
('Agachamento búlgaro', 'Com o pé de trás apoiado num banco, desces e sobes com a perna da frente. Trabalha pernas e glúteos.'),
('Afundos', 'Dás um passo em frente, dobras os dois joelhos e voltas a subir. Trabalha pernas e glúteos.'),
('Extensão de pernas', 'Sentado na máquina, esticas os joelhos para levantar o apoio. Trabalha a frente das coxas.'),
('Curl femoral deitado', 'Deitado de barriga para baixo, dobras os joelhos para puxar o apoio. Trabalha a parte de trás das coxas.'),
('Curl femoral sentado', 'Sentado na máquina, dobras os joelhos para puxar o apoio para baixo. Trabalha a parte de trás das coxas.'),
('Adutores na máquina', 'Sentado, fechas as pernas contra os apoios. Trabalha a parte de dentro das coxas.'),
('Abdutores na máquina', 'Sentado, abres as pernas contra os apoios. Trabalha os lados dos glúteos.'),
('Hip thrust', 'Com o cimo das costas apoiado num banco e a barra na anca, sobes a anca até o tronco ficar na horizontal. Trabalha os glúteos.'),
('Kickback de glúteos na polia', 'Com o tornozelo preso ao cabo, levas a perna para trás sem arquear as costas. Trabalha os glúteos.'),
('Elevação de gémeos em pé', 'De pé, sobes para a ponta dos pés e desces devagar. Trabalha os gémeos.'),
('Elevação de gémeos sentado', 'Sentado, com o peso sobre as coxas, sobes os calcanhares e desces devagar. Trabalha os gémeos.'),
('Curl de bíceps com barra', 'De pé, dobras os cotovelos para levar a barra aos ombros, sem balançar. Trabalha os bíceps.'),
('Curl martelo', 'Como o curl com halteres, mas com as palmas viradas uma para a outra. Trabalha os bíceps e o antebraço.'),
('Curl de bíceps na polia', 'De pé, dobras os cotovelos para puxar a pega de baixo até aos ombros. Trabalha os bíceps.'),
('Curl no banco Scott', 'Com os braços apoiados no banco inclinado, dobras os cotovelos para subir a barra. Trabalha os bíceps.'),
('Press francês', 'Deitado, dobras os cotovelos para descer a barra devagar até perto da testa e voltas a esticar os braços. Trabalha os tríceps.'),
('Extensão de tríceps acima da cabeça', 'Com o halter acima da cabeça, dobras os cotovelos para o descer atrás e voltas a esticar. Trabalha os tríceps.'),
('Supino com pega fechada', 'Supino com as mãos à largura dos ombros e os cotovelos junto ao corpo. Trabalha os tríceps e o peito.'),
('Crunch', 'Deitado de costas, com os joelhos dobrados, enrolas o tronco e levantas os ombros do chão. Trabalha os abdominais.'),
('Abdominais na máquina', 'Sentado na máquina, enrolas o tronco para a frente contra a resistência. Trabalha os abdominais.'),
('Crunch na polia', 'De joelhos, com a corda junto à cabeça, enrolas o tronco em direção ao chão. Trabalha os abdominais.'),
('Elevação de pernas suspenso', 'Pendurado na barra, sobes as pernas ou os joelhos sem balançar. Trabalha os abdominais.'),
('Curl de pulso', 'Com os antebraços apoiados e as palmas para cima, dobras os pulsos para subir o peso. Trabalha o antebraço.'),
('Passadeira', 'Andas ou corres na máquina, à velocidade e inclinação que escolheres. Trabalha o coração e as pernas.'),
('Bicicleta estática', 'Pedalas sentado, com a resistência que escolheres. Trabalha o coração e as pernas, com pouco impacto nos joelhos.'),
('Elíptica', 'Moves pernas e braços num movimento contínuo, sem levantar os pés dos pedais. Cardio com pouco impacto.'),
('Remo ergómetro', 'Sentado, empurras com as pernas e depois puxas a pega até ao peito. Cardio para o corpo todo.'),
('Escadas', 'Sobes degraus que não param de descer, ao ritmo que escolheres. Trabalha o coração, as pernas e os glúteos.'),
('Fundos na máquina', 'Sentado, empurras as pegas para baixo até esticar os braços. Trabalha os tríceps e o peito.'),
('Peso morto romeno com halteres', 'De joelhos ligeiramente dobrados e costas direitas, levas a anca para trás e desces os halteres. Trabalha a parte de trás da coxa.'),
('Peso morto sumo', 'De pés bem afastados e costas direitas, levantas a barra do chão com as mãos por dentro dos joelhos. Trabalha pernas e glúteos.'),
('Agachamento frontal', 'Agachas com a barra apoiada à frente, nos ombros, e o tronco direito. Trabalha sobretudo a frente das coxas.'),
('Hip thrust na máquina', 'Com as costas apoiadas na máquina, empurras o apoio para cima com a anca. Trabalha os glúteos.'),
('Elevação lateral na polia', 'De lado para a polia, levantas o braço para o lado até à altura do ombro. Trabalha os ombros.'),
('Curl inclinado com halteres', 'Sentado num banco inclinado, com os braços caídos, dobras os cotovelos para subir os halteres. Trabalha os bíceps.'),
('Gémeos na prensa', 'Na prensa, empurras a plataforma com a ponta dos pés, de joelhos quase esticados, sem os bloquear. Trabalha os gémeos.'),
('Prancha lateral', 'De lado, apoiado num antebraço, manténs o corpo direito sem deixar cair a anca. Trabalha os lados da barriga.'),
('Roda abdominal', 'De joelhos, fazes a roda avançar e voltas sem deixar cair a zona lombar. Trabalha os abdominais.'),
('Subida ao banco', 'Sobes para um banco com uma perna e desces com controlo. Trabalha pernas e glúteos.'),
('Supino declinado', 'Num banco com a cabeça mais baixa do que a anca, desces a barra até ao peito e empurras. Trabalha a parte de baixo do peito.'),
('Remada invertida', 'Pendurado por baixo de uma barra baixa, com o corpo direito, puxas o peito até à barra. Trabalha as costas e os bíceps.'),
('Caminhada', 'Andar a pé, na rua ou onde quiseres. Regista a duração e, se souberes, a distância.'),
('Corrida', 'Correr na rua ou em pista. Regista a duração e, se souberes, a distância.'),
('Aula de grupo', 'Qualquer aula do ginásio, como zumba, yoga ou pilates. Regista quanto tempo durou.');
--> statement-breakpoint
-- By alias too, for the legacy entries that stand in for a movement: 0011 and the
-- update above put its name among their aliases.
UPDATE `exercises` SET `description` = coalesce(
  (SELECT d.`description` FROM `__base_descriptions` d WHERE d.`name` = `exercises`.`name`),
  (SELECT d.`description` FROM `__base_descriptions` d
    WHERE instr(', ' || `exercises`.`aliases` || ', ', ', ' || d.`name` || ', ') > 0
    ORDER BY d.rowid LIMIT 1),
  '')
WHERE `user_id` IS NULL AND `description` = '';
--> statement-breakpoint
DROP TABLE `__base_descriptions`;
