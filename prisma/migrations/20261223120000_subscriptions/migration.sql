-- More periods for subscriptions: every 2, 3 and 6 months.
ALTER TYPE "Cycle" ADD VALUE 'two_months' BEFORE 'yearly';
ALTER TYPE "Cycle" ADD VALUE 'quarterly' BEFORE 'yearly';
ALTER TYPE "Cycle" ADD VALUE 'half_yearly' BEFORE 'yearly';

-- The subscription offered together with the price. It becomes a renewal when the offer is agreed.
ALTER TABLE "engagements" ADD COLUMN "sub_price" DECIMAL(14,2),
ADD COLUMN "sub_cycle" "Cycle";
