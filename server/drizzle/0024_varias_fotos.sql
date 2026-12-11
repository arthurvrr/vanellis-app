CREATE TABLE "option_photo" (
	"id" serial PRIMARY KEY NOT NULL,
	"option_id" integer NOT NULL,
	"url" varchar(255) NOT NULL,
	"alt" text,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_photo" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"url" varchar(255) NOT NULL,
	"alt" text,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "option_photo" ADD CONSTRAINT "option_photo_option_id_option_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."option"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_photo" ADD CONSTRAINT "product_photo_product_id_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- RF76, C228: a foto de hoje vira a principal (posição 0), com o mesmo texto alternativo.
INSERT INTO "product_photo" ("product_id", "url", "alt", "position") SELECT "id", "image_url", "image_alt", 0 FROM "product" WHERE "image_url" IS NOT NULL;--> statement-breakpoint
INSERT INTO "option_photo" ("option_id", "url", "alt", "position") SELECT "id", "image_url", NULL, 0 FROM "option" WHERE "image_url" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "option" DROP COLUMN "image_url";--> statement-breakpoint
ALTER TABLE "product" DROP COLUMN "image_url";--> statement-breakpoint
ALTER TABLE "product" DROP COLUMN "image_alt";