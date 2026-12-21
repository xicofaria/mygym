ALTER TABLE `calorie_goals` ADD `protein_g` real;--> statement-breakpoint
ALTER TABLE `calorie_goals` ADD `protein_per_kg` real;--> statement-breakpoint
ALTER TABLE `exercises` ADD `secondary_muscle_group` text;--> statement-breakpoint
ALTER TABLE `sets` ADD `kind` text DEFAULT 'working' NOT NULL;--> statement-breakpoint
ALTER TABLE `sets` ADD `rir` integer;