CREATE TABLE "reference_boards" (
	"canvas_id" text PRIMARY KEY NOT NULL,
	"scope" text NOT NULL,
	"workspace_id" text,
	"created_by" text NOT NULL,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "reference_boards_personal_idx" ON "reference_boards" USING btree ("created_by") WHERE "reference_boards"."scope" = 'personal';--> statement-breakpoint
CREATE UNIQUE INDEX "reference_boards_team_idx" ON "reference_boards" USING btree ("workspace_id") WHERE "reference_boards"."scope" = 'team';