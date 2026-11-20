CREATE TABLE `checkins` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`routine_id` text NOT NULL,
	`value` text NOT NULL,
	`source` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`routine_id`) REFERENCES `routines`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "checkins_value" CHECK("checkins"."value" IN ('full', 'minimum', 'missed', 'off')),
	CONSTRAINT "checkins_source" CHECK("checkins"."source" IN ('app', 'notification', 'review'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `checkins_date_routine` ON `checkins` (`date`,`routine_id`);--> statement-breakpoint
CREATE TABLE `daily_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`mode` text NOT NULL,
	`sessions_done` text NOT NULL,
	`tomorrow_target` text,
	`note` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "daily_reviews_mode" CHECK("daily_reviews"."mode" IN ('normal', 'minimum', 'off'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `daily_reviews_date_unique` ON `daily_reviews` (`date`);--> statement-breakpoint
CREATE TABLE `notification_log` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`kind` text NOT NULL,
	`ref_id` text DEFAULT '' NOT NULL,
	`sent_at` text NOT NULL,
	`status` text NOT NULL,
	`created_at` text NOT NULL,
	CONSTRAINT "notification_log_kind" CHECK("notification_log"."kind" IN ('routine', 'checkin', 'morning', 'nudge')),
	CONSTRAINT "notification_log_status" CHECK("notification_log"."status" IN ('sent', 'skipped_quiet', 'skipped_cap', 'failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notification_log_dedupe` ON `notification_log` (`date`,`kind`,`ref_id`);--> statement-breakpoint
CREATE TABLE `off_periods` (
	`id` text PRIMARY KEY NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text,
	`reason` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `plan_weeks` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`week_no` integer NOT NULL,
	`title` text NOT NULL,
	`topics` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plan_weeks_plan_week` ON `plan_weeks` (`plan_id`,`week_no`);--> statement-breakpoint
CREATE TABLE `plans` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`start_date` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `routines` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`identity` text DEFAULT '' NOT NULL,
	`full_version` text NOT NULL,
	`minimum_version` text NOT NULL,
	`after_what` text DEFAULT '' NOT NULL,
	`time` text,
	`place` text DEFAULT '' NOT NULL,
	`days` text DEFAULT '1111111' NOT NULL,
	`color` text NOT NULL,
	`session_id` text,
	`sort` integer DEFAULT 0 NOT NULL,
	`archived_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`timezone` text NOT NULL,
	`day_end` text DEFAULT '03:00' NOT NULL,
	`identity` text DEFAULT '' NOT NULL,
	`checkin_time` text DEFAULT '21:30' NOT NULL,
	`morning_time` text DEFAULT '06:30' NOT NULL,
	`quiet_start` text DEFAULT '22:30' NOT NULL,
	`quiet_end` text DEFAULT '06:00' NOT NULL,
	`max_push_per_day` integer,
	`bundle_window_min` integer DEFAULT 15 NOT NULL,
	`theme` text DEFAULT 'system' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "settings_single_row" CHECK("settings"."id" = 1),
	CONSTRAINT "settings_theme" CHECK("settings"."theme" IN ('system', 'light', 'dark'))
);
