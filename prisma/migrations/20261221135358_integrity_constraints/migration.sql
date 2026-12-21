-- Integrity rules from the spec that Prisma cannot express.

-- §4.7: an expense has exactly one source — a wallet, or a partner personally.
ALTER TABLE "expenses"
  ADD CONSTRAINT "expenses_one_source"
  CHECK (("paid_from_wallet_id" IS NULL) <> ("paid_by_partner_id" IS NULL));

-- §6.6: a renewal renewed by the client carries no cost and no charge.
ALTER TABLE "renewals"
  ADD CONSTRAINT "renewals_client_owned_is_free"
  CHECK ("renewed_by" <> 'client' OR ("cost_amount" = 0 AND "client_price" = 0));

-- Amounts are never negative on source documents (signs live in ledgers).
ALTER TABLE "payments"  ADD CONSTRAINT "payments_amount_positive"  CHECK ("amount" > 0);
ALTER TABLE "expenses"  ADD CONSTRAINT "expenses_amount_positive"  CHECK ("amount" > 0);
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_amount_positive" CHECK ("amount" > 0 AND "fee" >= 0);
ALTER TABLE "payouts"   ADD CONSTRAINT "payouts_amount_positive"   CHECK ("amount" > 0);
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_distinct_wallets" CHECK ("from_wallet_id" <> "to_wallet_id");

-- FX: EGP rows are always rate 1; rates are always positive.
ALTER TABLE "payments"  ADD CONSTRAINT "payments_fx"  CHECK ("fx_rate" > 0 AND ("currency" <> 'EGP' OR "fx_rate" = 1));
ALTER TABLE "expenses"  ADD CONSTRAINT "expenses_fx"  CHECK ("fx_rate" > 0 AND ("currency" <> 'EGP' OR "fx_rate" = 1));
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_fx" CHECK ("fx_rate" > 0 AND ("currency" <> 'EGP' OR "fx_rate" = 1));
ALTER TABLE "payouts"   ADD CONSTRAINT "payouts_fx"   CHECK ("fx_rate" > 0 AND ("currency" <> 'EGP' OR "fx_rate" = 1));

-- Percentages and weights stay in range.
ALTER TABLE "treasury_pct"    ADD CONSTRAINT "treasury_pct_range" CHECK ("pct" >= 0 AND "pct" <= 100);
ALTER TABLE "partner_weights" ADD CONSTRAINT "partner_weights_positive" CHECK ("weight" > 0);
