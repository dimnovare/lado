CREATE TABLE "faults" (
	"day" text NOT NULL,
	"place" text NOT NULL,
	"what" text NOT NULL,
	"n" integer DEFAULT 1 NOT NULL,
	"first" timestamp with time zone DEFAULT now() NOT NULL,
	"last" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "faults_day_place_what_pk" PRIMARY KEY("day","place","what")
);
