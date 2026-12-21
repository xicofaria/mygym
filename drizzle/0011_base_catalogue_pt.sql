ALTER TABLE `exercises` ADD `secondary_muscle_group` text;
--> statement-breakpoint
-- One row per movement. `previous_*` identify the English entries seeded by 0008,
-- which are renamed in place: same id, so sets, templates and favourites follow.
CREATE TABLE `__base_catalogue` (`name` text, `previous_name` text, `previous_aliases` text, `muscle_group` text, `secondary_muscle_group` text, `aliases` text, `equipment` text);
--> statement-breakpoint
INSERT INTO `__base_catalogue` VALUES
('Supino com barra', 'Bench Press', 'Supino, Supino com barra', 'Peito', 'Tríceps', 'Supino, Supino plano, Supino horizontal, Bench press, Barbell bench press', 'Barra'),
('Supino inclinado com halteres', 'Incline Dumbbell Press', 'Supino inclinado com halteres', 'Peito', 'Ombros', 'Press inclinado com halteres, Incline dumbbell press, Incline dumbbell bench press', 'Halteres'),
('Agachamento com barra', 'Squat', 'Agachamento', 'Pernas', 'Glúteos', 'Agachamento, Agachamento livre, Squat, Back squat, Barbell squat', 'Barra'),
('Prensa de pernas', 'Leg Press', 'Prensa de pernas, Prensa', 'Pernas', 'Glúteos', 'Prensa, Leg press, Prensa inclinada, Leg press 45 graus', 'Máquina'),
('Peso morto romeno', 'Romanian Deadlift', 'Peso morto romeno', 'Pernas', 'Glúteos', 'Romanian deadlift, RDL', 'Barra'),
('Peso morto', 'Deadlift', 'Peso morto', 'Lombar', 'Glúteos', 'Peso morto convencional, Deadlift, Conventional deadlift', 'Barra'),
('Remada com barra', 'Barbell Row', 'Remada com barra', 'Dorsal', 'Bíceps', 'Remada curvada, Remada curvada com barra, Barbell row, Bent-over row', 'Barra'),
('Elevações na barra', 'Pull Up', 'Elevações, Elevação na barra', 'Dorsal', 'Bíceps', 'Elevações, Elevação na barra, Dominadas, Pull up, Chin up', 'Peso corporal'),
('Puxada à frente', 'Lat Pulldown', 'Puxada alta, Puxada dorsal', 'Dorsal', 'Bíceps', 'Puxada alta, Puxada dorsal, Puxada na polia alta, Lat pulldown', 'Polia / cabo'),
('Press militar', 'Overhead Press', 'Press militar, Desenvolvimento de ombros', 'Ombros', 'Tríceps', 'Press militar com barra, Press de ombros com barra, Desenvolvimento de ombros, Overhead press, Military press, OHP', 'Barra'),
('Elevação lateral com halteres', 'Lateral Raise', 'Elevações laterais', 'Ombros', NULL, 'Elevação lateral, Elevações laterais, Lateral raise, Dumbbell lateral raise', 'Halteres'),
('Curl de bíceps com halteres', 'Bicep Curl', 'Flexão de bíceps, Rosca bíceps', 'Bíceps', 'Antebraço', 'Curl de bíceps, Curl com halteres, Flexão de bíceps, Rosca bíceps, Bicep curl, Biceps curl, Dumbbell curl', 'Halteres'),
('Extensão de tríceps na polia', 'Tricep Pushdown', 'Extensão de tríceps na polia', 'Tríceps', NULL, 'Tríceps na polia, Tricep pushdown, Triceps pushdown, Cable pushdown', 'Polia / cabo'),
('Prancha', 'Plank', 'Prancha', 'Abdominais', 'Lombar', 'Prancha abdominal, Prancha frontal, Plank', 'Peso corporal'),
('Supino inclinado com barra', NULL, NULL, 'Peito', 'Ombros', 'Press inclinado com barra, Incline bench press, Incline barbell press', 'Barra'),
('Supino com halteres', NULL, NULL, 'Peito', 'Tríceps', 'Supino plano com halteres, Press de peito com halteres, Dumbbell bench press', 'Halteres'),
('Press de peito na máquina', NULL, NULL, 'Peito', 'Tríceps', 'Press de peito, Supino na máquina, Prensa de peito, Chest press, Machine chest press', 'Máquina'),
('Peck deck', NULL, NULL, 'Peito', NULL, 'Pec deck, Aberturas na máquina, Voador, Borboleta, Butterfly, Machine fly', 'Máquina'),
('Aberturas com halteres', NULL, NULL, 'Peito', 'Ombros', 'Aberturas, Dumbbell fly, Chest fly', 'Halteres'),
('Aberturas na polia', NULL, NULL, 'Peito', 'Ombros', 'Cruzamento na polia, Cruzamento de cabos, Crossover, Cable crossover, Cable fly', 'Polia / cabo'),
('Flexões de braços', NULL, NULL, 'Peito', 'Tríceps', 'Flexões, Push up, Press up', 'Peso corporal'),
('Fundos nas paralelas', NULL, NULL, 'Peito', 'Tríceps', 'Fundos, Paralelas, Dips, Chest dips', 'Peso corporal'),
('Remada baixa na polia', NULL, NULL, 'Dorsal', 'Bíceps', 'Remada baixa, Remada sentada, Remada na polia, Seated cable row, Cable row', 'Polia / cabo'),
('Remada na máquina', NULL, NULL, 'Dorsal', 'Bíceps', 'Remada sentada na máquina, Machine row, Seated row machine, Chest-supported row', 'Máquina'),
('Remada unilateral com halter', NULL, NULL, 'Dorsal', 'Bíceps', 'Remada com halter, Remada com halteres, Serrote, One-arm dumbbell row, Dumbbell row', 'Halteres'),
('Remada em T', NULL, NULL, 'Dorsal', 'Bíceps', 'Remada na barra T, Remada cavalinho, T-bar row', 'Barra'),
('Elevações assistidas', NULL, NULL, 'Dorsal', 'Bíceps', 'Elevações na máquina, Elevações assistidas na máquina, Dominadas assistidas, Assisted pull up', 'Máquina'),
('Pullover na polia', NULL, NULL, 'Dorsal', NULL, 'Puxada com braços esticados, Straight-arm pulldown, Cable pullover', 'Polia / cabo'),
('Extensão lombar', NULL, NULL, 'Lombar', 'Glúteos', 'Hiperextensões, Hiperextensão lombar, Banco de lombares, Back extension, Hyperextension', 'Peso corporal'),
('Press de ombros com halteres', NULL, NULL, 'Ombros', 'Tríceps', 'Desenvolvimento com halteres, Dumbbell shoulder press, Seated dumbbell press', 'Halteres'),
('Press de ombros na máquina', NULL, NULL, 'Ombros', 'Tríceps', 'Press de ombros, Desenvolvimento na máquina, Shoulder press, Machine shoulder press', 'Máquina'),
('Elevação lateral na máquina', NULL, NULL, 'Ombros', NULL, 'Elevações laterais na máquina, Lateral raise machine, Machine lateral raise', 'Máquina'),
('Elevação frontal', NULL, NULL, 'Ombros', 'Peito', 'Elevações frontais, Elevação frontal com halteres, Front raise', 'Halteres'),
('Aberturas invertidas na máquina', NULL, NULL, 'Ombros', 'Dorsal', 'Peck deck invertido, Voador invertido, Deltoide posterior na máquina, Reverse pec deck, Reverse fly, Rear delt fly', 'Máquina'),
('Face pull', NULL, NULL, 'Ombros', 'Dorsal', 'Puxada à face, Puxada à cara, Rope face pull', 'Polia / cabo'),
('Encolhimento de ombros', NULL, NULL, 'Ombros', NULL, 'Encolhimentos, Trapézio com halteres, Shrug, Dumbbell shrug', 'Halteres'),
('Agachamento hack', NULL, NULL, 'Pernas', 'Glúteos', 'Hack squat, Agachamento na máquina hack, Hack squat machine', 'Máquina'),
('Agachamento no multipower', NULL, NULL, 'Pernas', 'Glúteos', 'Agachamento na Smith, Agachamento guiado, Smith machine squat, Smith squat', 'Máquina'),
('Agachamento goblet', NULL, NULL, 'Pernas', 'Glúteos', 'Agachamento com halter, Goblet squat', 'Halteres'),
('Agachamento búlgaro', NULL, NULL, 'Pernas', 'Glúteos', 'Bulgarian split squat, Bulgarian squat', 'Halteres'),
('Afundos', NULL, NULL, 'Pernas', 'Glúteos', 'Lunges, Lunge, Passadas, Walking lunges', 'Halteres'),
('Extensão de pernas', NULL, NULL, 'Pernas', NULL, 'Extensão de quadricípites, Extensão de joelhos, Cadeira extensora, Leg extension', 'Máquina'),
('Curl femoral deitado', NULL, NULL, 'Pernas', NULL, 'Flexão de pernas deitado, Leg curl deitado, Mesa flexora, Lying leg curl', 'Máquina'),
('Curl femoral sentado', NULL, NULL, 'Pernas', NULL, 'Curl femoral, Flexão de pernas, Flexão de pernas sentado, Cadeira flexora, Leg curl, Seated leg curl', 'Máquina'),
('Adutores na máquina', NULL, NULL, 'Pernas', NULL, 'Adutores, Máquina de adutores, Adução da anca, Hip adduction, Adductor machine', 'Máquina'),
('Abdutores na máquina', NULL, NULL, 'Glúteos', NULL, 'Abdutores, Máquina de abdutores, Abdução da anca, Hip abduction, Abductor machine', 'Máquina'),
('Hip thrust', NULL, NULL, 'Glúteos', 'Pernas', 'Elevação da anca com barra, Elevação pélvica, Barbell hip thrust', 'Barra'),
('Kickback de glúteos na polia', NULL, NULL, 'Glúteos', NULL, 'Kickback de glúteos, Extensão da anca na polia, Cable kickback, Glute kickback', 'Polia / cabo'),
('Elevação de gémeos em pé', NULL, NULL, 'Gémeos', NULL, 'Gémeos em pé, Elevação de gémeos, Gémeos na máquina, Standing calf raise, Calf raise', 'Máquina'),
('Elevação de gémeos sentado', NULL, NULL, 'Gémeos', NULL, 'Gémeos sentado, Seated calf raise', 'Máquina'),
('Curl de bíceps com barra', NULL, NULL, 'Bíceps', 'Antebraço', 'Curl com barra, Curl com barra EZ, Barbell curl, EZ bar curl', 'Barra'),
('Curl martelo', NULL, NULL, 'Bíceps', 'Antebraço', 'Martelo, Curl martelo com halteres, Hammer curl', 'Halteres'),
('Curl de bíceps na polia', NULL, NULL, 'Bíceps', 'Antebraço', 'Curl na polia, Cable curl', 'Polia / cabo'),
('Curl no banco Scott', NULL, NULL, 'Bíceps', 'Antebraço', 'Curl Scott, Preacher curl', 'Barra'),
('Press francês', NULL, NULL, 'Tríceps', NULL, 'Extensão de tríceps deitado, Tríceps à testa, French press, Skull crusher, Lying triceps extension', 'Barra'),
('Extensão de tríceps acima da cabeça', NULL, NULL, 'Tríceps', NULL, 'Extensão de tríceps por cima da cabeça, Tríceps com halter, Overhead triceps extension', 'Halteres'),
('Supino com pega fechada', NULL, NULL, 'Tríceps', 'Peito', 'Supino fechado, Supino de pega estreita, Close-grip bench press', 'Barra'),
('Crunch', NULL, NULL, 'Abdominais', NULL, 'Abdominais, Abdominais no chão, Crunch abdominal, Sit up', 'Peso corporal'),
('Abdominais na máquina', NULL, NULL, 'Abdominais', NULL, 'Crunch na máquina, Ab crunch machine, Abdominal machine', 'Máquina'),
('Crunch na polia', NULL, NULL, 'Abdominais', NULL, 'Abdominais na polia, Cable crunch', 'Polia / cabo'),
('Elevação de pernas suspenso', NULL, NULL, 'Abdominais', NULL, 'Elevação de pernas, Elevação de joelhos suspenso, Hanging leg raise, Leg raise, Knee raise', 'Peso corporal'),
('Curl de pulso', NULL, NULL, 'Antebraço', NULL, 'Flexão de pulso, Wrist curl', 'Halteres'),
('Passadeira', NULL, NULL, 'Cardio', NULL, 'Corrida na passadeira, Caminhada na passadeira, Tapete rolante, Treadmill', 'Máquina'),
('Bicicleta estática', NULL, NULL, 'Cardio', NULL, 'Bicicleta, Bicicleta de spinning, Stationary bike, Exercise bike, Indoor cycling', 'Máquina'),
('Elíptica', NULL, NULL, 'Cardio', NULL, 'Máquina elíptica, Elliptical, Cross trainer', 'Máquina'),
('Remo ergómetro', NULL, NULL, 'Cardio', NULL, 'Remo, Remo indoor, Máquina de remo, Rowing machine, Rower', 'Máquina'),
('Escadas', NULL, NULL, 'Cardio', NULL, 'Máquina de escadas, Simulador de escadas, Stair climber, Stairmaster', 'Máquina');
--> statement-breakpoint
-- Before 0008 any account could create or edit common entries. Keep the aliases
-- and equipment they typed, and leave the row alone if the new name is taken.
UPDATE `exercises` SET
  `name` = c.`name`,
  `muscle_group` = c.`muscle_group`,
  `secondary_muscle_group` = c.`secondary_muscle_group`,
  `aliases` = CASE WHEN `exercises`.`aliases` IN ('', c.`previous_aliases`) THEN c.`aliases` ELSE c.`aliases` || ', ' || `exercises`.`aliases` END,
  `equipment` = CASE WHEN `exercises`.`equipment` = '' THEN c.`equipment` ELSE `exercises`.`equipment` END
FROM `__base_catalogue` c
WHERE `exercises`.`user_id` IS NULL
  AND `exercises`.`name` = c.`previous_name`
  AND NOT EXISTS (SELECT 1 FROM `exercises` taken WHERE taken.`user_id` IS NULL AND taken.`name` = c.`name`);
--> statement-breakpoint
-- A legacy common entry already named like one of these movements stands in for
-- it under its own name; only what it is missing is filled in.
UPDATE `exercises` SET
  `muscle_group` = CASE WHEN coalesce(`exercises`.`muscle_group`, '') = '' THEN c.`muscle_group` ELSE `exercises`.`muscle_group` END,
  `secondary_muscle_group` = c.`secondary_muscle_group`,
  `aliases` = CASE WHEN `exercises`.`aliases` <> '' THEN `exercises`.`aliases` WHEN `exercises`.`name` = c.`name` THEN c.`aliases` ELSE c.`name` || ', ' || c.`aliases` END,
  `equipment` = CASE WHEN `exercises`.`equipment` = '' THEN c.`equipment` ELSE `exercises`.`equipment` END
FROM `__base_catalogue` c
WHERE `exercises`.`user_id` IS NULL
  AND c.`previous_name` IS NULL
  AND instr(lower(', ' || c.`name` || ', ' || c.`aliases` || ', '), lower(', ' || `exercises`.`name` || ', ')) > 0;
--> statement-breakpoint
INSERT INTO `exercises` (`name`, `muscle_group`, `secondary_muscle_group`, `aliases`, `equipment`)
SELECT c.`name`, c.`muscle_group`, c.`secondary_muscle_group`, c.`aliases`, c.`equipment`
FROM `__base_catalogue` c
WHERE NOT EXISTS (
  SELECT 1 FROM `exercises` e
  WHERE e.`user_id` IS NULL
    AND instr(lower(', ' || c.`name` || ', ' || c.`aliases` || ', '), lower(', ' || e.`name` || ', ')) > 0
);
--> statement-breakpoint
DROP TABLE `__base_catalogue`;
