CREATE TABLE "paper_files" (
	"paper_id" integer PRIMARY KEY NOT NULL,
	"bytes" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "papers" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"load_id" integer,
	"kind" text DEFAULT 'other' NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"size" integer NOT NULL,
	"hash" text NOT NULL,
	"words" text DEFAULT '' NOT NULL,
	"found" jsonb,
	"read_at" timestamp with time zone,
	"trouble" text,
	"settled" boolean DEFAULT false NOT NULL,
	"alone" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prefs" (
	"company_id" integer PRIMARY KEY NOT NULL,
	"reader" boolean DEFAULT false NOT NULL,
	"reader_since" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "rules" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"field" text NOT NULL,
	"value" text NOT NULL,
	"then_field" text NOT NULL,
	"then_value" text NOT NULL,
	"used" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "changes" ADD COLUMN "by" text DEFAULT 'person' NOT NULL;--> statement-breakpoint
ALTER TABLE "loads" ADD COLUMN "gross" integer;--> statement-breakpoint
ALTER TABLE "loads" ADD COLUMN "tare" integer;--> statement-breakpoint
ALTER TABLE "loads" ADD COLUMN "ticket" text;--> statement-breakpoint
ALTER TABLE "loads" ADD COLUMN "extra" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "paper_files" ADD CONSTRAINT "paper_files_paper_id_papers_id_fk" FOREIGN KEY ("paper_id") REFERENCES "public"."papers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "papers" ADD CONSTRAINT "papers_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "papers" ADD CONSTRAINT "papers_load_id_loads_id_fk" FOREIGN KEY ("load_id") REFERENCES "public"."loads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prefs" ADD CONSTRAINT "prefs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rules" ADD CONSTRAINT "rules_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "papers_once" ON "papers" USING btree ("company_id","hash");--> statement-breakpoint
CREATE INDEX "papers_load" ON "papers" USING btree ("load_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rules_once" ON "rules" USING btree ("company_id","field","value","then_field");