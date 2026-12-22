ALTER TABLE `food_entries` ADD `submission_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `food_entries_user_submission_unique` ON `food_entries` (`user_id`,`submission_id`);--> statement-breakpoint
ALTER TABLE `workouts` ADD `submission_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `workouts_user_submission_unique` ON `workouts` (`user_id`,`submission_id`);