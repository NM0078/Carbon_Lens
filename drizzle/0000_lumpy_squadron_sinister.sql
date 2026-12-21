CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`report` text NOT NULL,
	`event` text NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `evidence` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`report` text NOT NULL,
	`entry` text NOT NULL,
	`file` text NOT NULL,
	`bytes` integer NOT NULL,
	`mime` text NOT NULL,
	`hash` text NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `proof` ON `evidence` (`owner`,`report`);--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `plans` (
	`report` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`data` text NOT NULL,
	`updated` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `privacy_log` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`version` text NOT NULL,
	`purpose` text NOT NULL,
	`choice` integer NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `reports` (
	`id` text NOT NULL,
	`rev` integer NOT NULL,
	`owner` text NOT NULL,
	`site` text NOT NULL,
	`created` text NOT NULL,
	`process` text NOT NULL,
	`profile` text NOT NULL,
	`demo` integer NOT NULL,
	`version` text NOT NULL,
	`total` real,
	`count` integer NOT NULL,
	`snapshot` text NOT NULL,
	PRIMARY KEY(`id`, `rev`),
	FOREIGN KEY (`site`) REFERENCES `facilities`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `owner_records` ON `reports` (`owner`,`created`);--> statement-breakpoint
CREATE TABLE `facilities` (
	`id` text PRIMARY KEY NOT NULL,
	`org` text NOT NULL,
	`name` text NOT NULL,
	FOREIGN KEY (`org`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action
);
