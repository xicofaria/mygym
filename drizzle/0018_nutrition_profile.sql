CREATE TABLE `meal_plans` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`plan` text NOT NULL,
	`today_plan` text,
	`today_key` text,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `meal_plans_user_id_unique` ON `meal_plans` (`user_id`);--> statement-breakpoint
CREATE TABLE `nutrition_profiles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`sex` text NOT NULL,
	`birth_date` text NOT NULL,
	`activity` text NOT NULL,
	`objective` text NOT NULL,
	`pace` text NOT NULL,
	`target_weight_kg` real NOT NULL,
	`food_preferences` text,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `nutrition_profiles_user_id_unique` ON `nutrition_profiles` (`user_id`);