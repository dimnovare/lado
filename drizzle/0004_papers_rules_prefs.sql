ALTER TABLE "prefs" ADD COLUMN "work" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "prefs" ADD COLUMN "uses" jsonb DEFAULT '[]'::jsonb NOT NULL;