CREATE TABLE "bin" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"what" text NOT NULL,
	"name" text NOT NULL,
	"who" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"row" jsonb NOT NULL,
	"bytes" "bytea"
);
--> statement-breakpoint
ALTER TABLE "changes" ADD COLUMN "who" text;--> statement-breakpoint
ALTER TABLE "prefs" ADD COLUMN "last_no" text;--> statement-breakpoint
ALTER TABLE "bin" ADD CONSTRAINT "bin_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bin_company" ON "bin" USING btree ("company_id","at");