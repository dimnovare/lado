CREATE TABLE "keys" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"name" text NOT NULL,
	"may" text NOT NULL,
	"hash" text NOT NULL,
	"source_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "outlets" (
	"company_id" integer NOT NULL,
	"register" text NOT NULL,
	"how" text DEFAULT 'hand' NOT NULL,
	"done" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"recovery" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "outlets_company_id_register_pk" PRIMARY KEY("company_id","register")
);
--> statement-breakpoint
CREATE TABLE "parties" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"code" text,
	"address" text,
	"contact" text,
	"phone" text,
	"email" text
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"url" text,
	"signature" text DEFAULT '' NOT NULL,
	"columns" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"same" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"unit" text,
	"newer" boolean DEFAULT true NOT NULL,
	"last_at" timestamp with time zone,
	"total" integer DEFAULT 0 NOT NULL,
	"added" integer DEFAULT 0 NOT NULL,
	"known" integer DEFAULT 0 NOT NULL,
	"changed" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "imports" ADD COLUMN "what" text DEFAULT 'loads' NOT NULL;--> statement-breakpoint
ALTER TABLE "imports" ADD COLUMN "kind" text DEFAULT 'file' NOT NULL;--> statement-breakpoint
ALTER TABLE "imports" ADD COLUMN "url" text;--> statement-breakpoint
ALTER TABLE "imports" ADD COLUMN "source_id" integer;--> statement-breakpoint
ALTER TABLE "loads" ADD COLUMN "source_id" integer;--> statement-breakpoint
ALTER TABLE "keys" ADD CONSTRAINT "keys_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "keys" ADD CONSTRAINT "keys_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outlets" ADD CONSTRAINT "outlets_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parties" ADD CONSTRAINT "parties_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "keys_hash" ON "keys" USING btree ("hash");--> statement-breakpoint
CREATE INDEX "keys_company" ON "keys" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "parties_once" ON "parties" USING btree ("company_id","key");--> statement-breakpoint
CREATE INDEX "sources_company" ON "sources" USING btree ("company_id");--> statement-breakpoint
ALTER TABLE "imports" ADD CONSTRAINT "imports_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loads" ADD CONSTRAINT "loads_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE set null ON UPDATE no action;