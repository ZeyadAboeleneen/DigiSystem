-- AlterTable
ALTER TABLE "push_subscriptions" ADD COLUMN     "lang" TEXT NOT NULL DEFAULT 'en',
ADD COLUMN     "user_agent" TEXT;

-- AlterTable
ALTER TABLE "contract_templates" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "contracts" ADD COLUMN     "body_html" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "created_by" UUID,
ADD COLUMN     "sent_at" DATE,
ADD COLUMN     "title" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "values" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "data" JSONB,
ADD COLUMN     "href" TEXT,
ADD COLUMN     "pushed_at" TIMESTAMPTZ;

-- CreateIndex
CREATE INDEX "notifications_created_at_idx" ON "notifications"("created_at");

