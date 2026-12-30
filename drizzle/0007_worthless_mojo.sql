CREATE TABLE "outs" (
	"company_id" integer NOT NULL,
	"email" text NOT NULL,
	CONSTRAINT "outs_company_id_email_pk" PRIMARY KEY("company_id","email")
);
--> statement-breakpoint
CREATE TABLE "reads" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"paper_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "reads_a_day" integer DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE "loads" ADD COLUMN "link_no" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "outs" ADD CONSTRAINT "outs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reads" ADD CONSTRAINT "reads_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reads" ADD CONSTRAINT "reads_paper_id_papers_id_fk" FOREIGN KEY ("paper_id") REFERENCES "public"."papers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reads_day" ON "reads" USING btree ("company_id","created_at");