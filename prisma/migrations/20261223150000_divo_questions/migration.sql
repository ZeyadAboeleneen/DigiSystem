-- What partners ask DIVO: private to each partner, and what he learns from when they correct him.
CREATE TABLE "divo_questions" (
    "id" UUID NOT NULL,
    "partner_id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "engine" TEXT NOT NULL,
    "topic" TEXT,
    "taught_as" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "divo_questions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "divo_questions_partner_id_created_at_idx" ON "divo_questions"("partner_id", "created_at");

ALTER TABLE "divo_questions" ADD CONSTRAINT "divo_questions_partner_id_fkey" FOREIGN KEY ("partner_id") REFERENCES "partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;
