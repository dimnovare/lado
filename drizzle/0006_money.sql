CREATE TABLE "bank_rows" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"key" text NOT NULL,
	"date" text NOT NULL,
	"amount" integer NOT NULL,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"own" text,
	"party" text,
	"iban" text,
	"reference" text,
	"text" text DEFAULT '' NOT NULL,
	"e2e" text,
	"account" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "deals" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"ref" text NOT NULL,
	"seller" text,
	"from_place" text,
	"from_country" text,
	"buyer" text,
	"to_place" text,
	"to_country" text,
	"material" text,
	"waste_code" text,
	"kg" integer,
	"buy" integer,
	"sell" integer,
	"haul" integer,
	"until" text,
	"step" text DEFAULT 'wait' NOT NULL,
	"yes_by" text,
	"yes_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hand_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"date" text NOT NULL,
	"text" text NOT NULL,
	"moves" jsonb NOT NULL,
	"by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invoice_lines" (
	"id" serial PRIMARY KEY NOT NULL,
	"invoice_id" integer NOT NULL,
	"no" integer NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"qty" integer,
	"unit" text DEFAULT 't' NOT NULL,
	"price" integer,
	"net" integer NOT NULL,
	"rate" double precision DEFAULT 0 NOT NULL,
	"tax" text DEFAULT 'home' NOT NULL,
	"load_id" integer,
	"account" text
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"way" text NOT NULL,
	"kind" text DEFAULT 'goods' NOT NULL,
	"number" text,
	"date" text,
	"due" text,
	"party" text,
	"code" text,
	"vat_no" text,
	"iban" text,
	"reference" text,
	"country" text,
	"address" text,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"net" integer,
	"vat" integer,
	"total" integer,
	"step" text DEFAULT 'wait' NOT NULL,
	"said_by" text,
	"said_at" timestamp with time zone,
	"note" text,
	"accepted" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"source" text NOT NULL,
	"paper_id" integer,
	"credit_of" integer,
	"ordered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "money_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"who" text NOT NULL,
	"what" text NOT NULL,
	"about" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pays" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"row_id" integer NOT NULL,
	"invoice_id" integer NOT NULL,
	"amount" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_moves" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"yard_id" integer NOT NULL,
	"date" text NOT NULL,
	"waste_code" text NOT NULL,
	"kg" integer NOT NULL,
	"why" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "yards" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"name" text NOT NULL,
	"place" text NOT NULL,
	"limits" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "own" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "loads" ADD COLUMN "planned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "loads" ADD COLUMN "arrived" text;--> statement-breakpoint
ALTER TABLE "loads" ADD COLUMN "there" integer;--> statement-breakpoint
ALTER TABLE "loads" ADD COLUMN "deal_id" integer;--> statement-breakpoint
ALTER TABLE "loads" ADD COLUMN "buy" integer;--> statement-breakpoint
ALTER TABLE "loads" ADD COLUMN "sell" integer;--> statement-breakpoint
ALTER TABLE "loads" ADD COLUMN "haul" integer;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "vat_no" text;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "banks" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "days" integer;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "account" text;--> statement-breakpoint
ALTER TABLE "prefs" ADD COLUMN "pay_by" text DEFAULT 'sent' NOT NULL;--> statement-breakpoint
ALTER TABLE "prefs" ADD COLUMN "slack" integer DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE "prefs" ADD COLUMN "auto" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "prefs" ADD COLUMN "closed_to" text;--> statement-breakpoint
ALTER TABLE "prefs" ADD COLUMN "chart" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "bank_rows" ADD CONSTRAINT "bank_rows_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deals" ADD CONSTRAINT "deals_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hand_entries" ADD CONSTRAINT "hand_entries_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_load_id_loads_id_fk" FOREIGN KEY ("load_id") REFERENCES "public"."loads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_paper_id_papers_id_fk" FOREIGN KEY ("paper_id") REFERENCES "public"."papers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_credit_of_invoices_id_fk" FOREIGN KEY ("credit_of") REFERENCES "public"."invoices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_log" ADD CONSTRAINT "money_log_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pays" ADD CONSTRAINT "pays_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pays" ADD CONSTRAINT "pays_row_id_bank_rows_id_fk" FOREIGN KEY ("row_id") REFERENCES "public"."bank_rows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pays" ADD CONSTRAINT "pays_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_moves" ADD CONSTRAINT "stock_moves_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_moves" ADD CONSTRAINT "stock_moves_yard_id_yards_id_fk" FOREIGN KEY ("yard_id") REFERENCES "public"."yards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "yards" ADD CONSTRAINT "yards_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bank_rows_once" ON "bank_rows" USING btree ("company_id","key");--> statement-breakpoint
CREATE UNIQUE INDEX "deals_once" ON "deals" USING btree ("company_id","ref");--> statement-breakpoint
CREATE INDEX "hand_entries_company" ON "hand_entries" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "invoice_lines_of" ON "invoice_lines" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "invoice_lines_load" ON "invoice_lines" USING btree ("load_id");--> statement-breakpoint
CREATE INDEX "invoices_company" ON "invoices" USING btree ("company_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_ours" ON "invoices" USING btree ("company_id","number") WHERE way = 'out';--> statement-breakpoint
CREATE INDEX "money_log_company" ON "money_log" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pays_once" ON "pays" USING btree ("row_id","invoice_id");--> statement-breakpoint
CREATE INDEX "pays_invoice" ON "pays" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "stock_moves_yard" ON "stock_moves" USING btree ("yard_id");--> statement-breakpoint
CREATE INDEX "yards_company" ON "yards" USING btree ("company_id");--> statement-breakpoint
ALTER TABLE "loads" ADD CONSTRAINT "loads_deal_id_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."deals"("id") ON DELETE set null ON UPDATE no action;