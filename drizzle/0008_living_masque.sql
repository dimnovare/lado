ALTER TABLE "loads" ADD COLUMN "off_ok" integer;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "slack" integer;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "slack_pct" integer;--> statement-breakpoint
ALTER TABLE "prefs" ADD COLUMN "slack_pct" integer DEFAULT 0 NOT NULL;