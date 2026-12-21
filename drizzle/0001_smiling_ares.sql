CREATE TABLE `credit_areas` (
	`project` text NOT NULL,
	`code` text NOT NULL,
	`level` text NOT NULL,
	`name` text NOT NULL,
	`rai` real,
	`source` text NOT NULL,
	PRIMARY KEY(`project`, `code`),
	FOREIGN KEY (`project`) REFERENCES `credit_projects`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `credit_lots` (
	`id` text PRIMARY KEY NOT NULL,
	`project` text NOT NULL,
	`seq` integer NOT NULL,
	`series` text NOT NULL,
	`first_no` integer NOT NULL,
	`last_no` integer NOT NULL,
	`vintage` integer NOT NULL,
	`balance` integer NOT NULL,
	`status` text NOT NULL,
	`verified_at` text NOT NULL,
	`registry_ref` text NOT NULL,
	FOREIGN KEY (`project`,`seq`) REFERENCES `credit_rounds`(`project`,`seq`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "stock" CHECK(first_no>0 and last_no>=first_no and balance between 0 and last_no-first_no+1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `series_start` ON `credit_lots` (`series`,`first_no`);--> statement-breakpoint
CREATE TABLE `cl_members` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`digest` text,
	`expires` integer NOT NULL,
	`actor` text,
	`joined` text,
	CONSTRAINT "allowed_role" CHECK(role in ('editor','viewer'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `team_email` ON `cl_members` (`owner`,`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `team_actor` ON `cl_members` (`owner`,`actor`);--> statement-breakpoint
CREATE TABLE `credit_offers` (
	`lot` text PRIMARY KEY NOT NULL,
	`seller` text NOT NULL,
	`units` integer NOT NULL,
	`satang` integer NOT NULL,
	`confirmed_at` text NOT NULL,
	`expires_at` text NOT NULL,
	`evidence` text NOT NULL,
	`reviewed_by` text NOT NULL,
	`enabled` integer NOT NULL,
	FOREIGN KEY (`lot`) REFERENCES `credit_lots`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "price_quantity" CHECK(units>0 and satang>0 and confirmed_at<expires_at)
);
--> statement-breakpoint
CREATE TABLE `cl_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`created` text NOT NULL,
	`verified` text,
	`challenge` text,
	`sent` integer
);
--> statement-breakpoint
CREATE TABLE `credit_projects` (
	`id` text PRIMARY KEY NOT NULL,
	`reg` text NOT NULL,
	`standard` text NOT NULL,
	`title` text NOT NULL,
	`type` text NOT NULL,
	`provinces` text NOT NULL,
	`state` text NOT NULL,
	`method` text,
	`registered` text NOT NULL,
	`developer` text NOT NULL,
	`url` text NOT NULL,
	`checked` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `registration` ON `credit_projects` (`standard`,`reg`);--> statement-breakpoint
CREATE TABLE `credit_rounds` (
	`project` text NOT NULL,
	`seq` integer NOT NULL,
	`start` text NOT NULL,
	`end` text NOT NULL,
	`approved` text NOT NULL,
	`requested` integer NOT NULL,
	`certified` integer,
	`proof` text,
	PRIMARY KEY(`project`, `seq`),
	FOREIGN KEY (`project`) REFERENCES `credit_projects`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "proof_pair" CHECK((certified is null)=(proof is null))
);
--> statement-breakpoint
CREATE INDEX `round_by_date` ON `credit_rounds` (`approved`);