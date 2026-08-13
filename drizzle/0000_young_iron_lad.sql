CREATE TABLE `applications` (
	`email` text PRIMARY KEY NOT NULL,
	`stage1_data` text DEFAULT '{}' NOT NULL,
	`stage1_submitted_at` text,
	`stage2_open` integer DEFAULT 0 NOT NULL,
	`stage2_data` text DEFAULT '{}' NOT NULL,
	`stage2_submitted_at` text,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`token` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`email` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `uploads` (
	`id` text PRIMARY KEY NOT NULL,
	`application_email` text NOT NULL,
	`document_code` text NOT NULL,
	`object_key` text NOT NULL,
	`filename` text NOT NULL,
	`content_type` text NOT NULL,
	`size` integer NOT NULL,
	`created_at` text NOT NULL
);
