CREATE TABLE "image_request_confirmations" (
	"id" text PRIMARY KEY NOT NULL,
	"request_id" text NOT NULL,
	"user_id" text NOT NULL,
	"confirmed_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "image_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"canvas_id" text NOT NULL,
	"owner_id" text,
	"requested_by" text NOT NULL,
	"prompt" text NOT NULL,
	"aspect" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"error" text,
	"asset_id" text,
	"asset_ext" text,
	"confirmed_by" text,
	"confirmed_at" bigint,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE INDEX "image_request_confirmations_at_idx" ON "image_request_confirmations" USING btree ("confirmed_at");--> statement-breakpoint
CREATE INDEX "image_request_confirmations_user_idx" ON "image_request_confirmations" USING btree ("user_id","confirmed_at");--> statement-breakpoint
CREATE INDEX "image_requests_canvas_idx" ON "image_requests" USING btree ("canvas_id");--> statement-breakpoint
CREATE INDEX "image_requests_confirmed_idx" ON "image_requests" USING btree ("confirmed_at");