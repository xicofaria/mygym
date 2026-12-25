CREATE INDEX `workout_template_exercises_exercise_idx` ON `workout_template_exercises` (`exercise_id`);--> statement-breakpoint
CREATE TABLE `__base_additions` (`name` text, `muscle_group` text, `secondary_muscle_group` text, `aliases` text, `equipment` text, `measure` text, `description` text);
--> statement-breakpoint
INSERT INTO `__base_additions` VALUES
('Press Arnold', 'Ombros', 'Tríceps', 'Arnold press, Press de ombros Arnold', 'Halteres', 'load', 'Começas com as palmas viradas para ti e rodas os halteres enquanto os empurras para cima. Trabalha os ombros.'),
('Good morning', 'Pernas', 'Lombar', 'Bom dia com barra, Barbell good morning', 'Barra', 'load', 'Com a barra atrás dos ombros e pouco peso, levas a anca para trás sem curvar as costas. Trabalha a parte de trás das coxas.'),
('Burpees', 'Corpo inteiro', NULL, 'Burpee', 'Peso corporal', 'reps', 'Agachas, levas os pés para trás até à posição de flexão, voltas e saltas. Trabalha o corpo todo e o coração.'),
('Balanço com kettlebell', 'Glúteos', 'Pernas', 'Kettlebell swing, Swing com kettlebell', 'Outro', 'load', 'De costas direitas, esticas a anca com força para o peso balançar até à altura do peito. Trabalha os glúteos e as pernas.'),
('Peso morto com kettlebell', 'Pernas', 'Glúteos', 'Kettlebell deadlift', 'Outro', 'load', 'Com o peso no chão, entre os pés, e as costas direitas, empurras o chão com os pés até ficares de pé. Trabalha pernas e glúteos.'),
('Natação', 'Cardio', NULL, 'Natação na piscina, Swimming', '', 'cardio', 'Nadar na piscina, no estilo e ao ritmo que preferires. Regista a duração e, se souberes, a distância.'),
('Remada com elástico', 'Dorsal', 'Bíceps', 'Remada com banda elástica, Band row', 'Outro', 'reps', 'Com o elástico bem preso à tua frente, puxas as pontas até à barriga, de costas direitas. Trabalha as costas e os bíceps.'),
('Aberturas com elástico', 'Ombros', 'Dorsal', 'Afastamento com elástico, Band pull-apart', 'Outro', 'reps', 'De braços esticados à frente, afastas as mãos até o elástico chegar ao peito. Trabalha a parte de trás dos ombros.'),
('Passos laterais com elástico', 'Glúteos', NULL, 'Lateral band walk, Monster walk', 'Outro', 'reps', 'Com o elástico à volta das pernas e os joelhos um pouco dobrados, dás passos para o lado. Trabalha os lados dos glúteos.');
--> statement-breakpoint
-- As in 0016: a legacy common entry already named like one of these stands in for
-- it, and only what it is missing is filled in. Private exercises are never read
-- or written; `selectableExercises` deals with equal names.
UPDATE `exercises` SET
  `muscle_group` = CASE WHEN coalesce(`exercises`.`muscle_group`, '') = '' THEN c.`muscle_group` ELSE `exercises`.`muscle_group` END,
  `secondary_muscle_group` = coalesce(`exercises`.`secondary_muscle_group`, c.`secondary_muscle_group`),
  `aliases` = CASE WHEN `exercises`.`aliases` <> '' THEN `exercises`.`aliases` WHEN `exercises`.`name` = c.`name` THEN c.`aliases` ELSE c.`name` || ', ' || c.`aliases` END,
  `equipment` = CASE WHEN `exercises`.`equipment` = '' THEN c.`equipment` ELSE `exercises`.`equipment` END,
  `measure` = CASE WHEN EXISTS (SELECT 1 FROM `sets` s WHERE s.`exercise_id` = `exercises`.`id`) THEN `exercises`.`measure` ELSE c.`measure` END,
  `description` = CASE WHEN `exercises`.`description` = '' THEN c.`description` ELSE `exercises`.`description` END
FROM `__base_additions` c
WHERE `exercises`.`user_id` IS NULL
  AND instr(lower(', ' || c.`name` || ', ' || c.`aliases` || ', '), lower(', ' || `exercises`.`name` || ', ')) > 0;
--> statement-breakpoint
INSERT INTO `exercises` (`name`, `muscle_group`, `secondary_muscle_group`, `aliases`, `equipment`, `measure`, `description`)
SELECT c.`name`, c.`muscle_group`, c.`secondary_muscle_group`, c.`aliases`, c.`equipment`, c.`measure`, c.`description`
FROM `__base_additions` c
WHERE NOT EXISTS (
  SELECT 1 FROM `exercises` e
  WHERE e.`user_id` IS NULL
    AND instr(lower(', ' || c.`name` || ', ' || c.`aliases` || ', '), lower(', ' || e.`name` || ', ')) > 0
);
--> statement-breakpoint
DROP TABLE `__base_additions`;
