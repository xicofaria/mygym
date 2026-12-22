ALTER TABLE `exercises` ADD `measure` text DEFAULT 'load' NOT NULL;--> statement-breakpoint
ALTER TABLE `sets` ADD `duration_s` integer;--> statement-breakpoint
ALTER TABLE `sets` ADD `distance_m` integer;--> statement-breakpoint
-- Common exercises only: nobody can edit them, while a private one keeps the
-- default until its owner chooses. Sets already logged are never converted.
UPDATE `exercises` SET `measure` = 'cardio'
WHERE `user_id` IS NULL AND lower(trim(`muscle_group`)) = 'cardio';
--> statement-breakpoint
UPDATE `exercises` SET `measure` = 'reps'
WHERE `user_id` IS NULL AND `equipment` = 'Peso corporal' AND `measure` = 'load';
--> statement-breakpoint
UPDATE `exercises` SET `measure` = 'time'
WHERE `user_id` IS NULL AND lower(trim(`name`)) IN ('prancha', 'prancha abdominal', 'prancha frontal', 'plank');
