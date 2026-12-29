-- Follow-up migration: quotation values retain their source precision.
-- Customer-facing price formatting is a presentation concern.
alter table public.vmi_abr_shipments
  alter column source_quotation_discount_amount_before_vat type numeric;
alter table public.vmi_abr_lines
  alter column price_entered type numeric,
  alter column unit_price_before_vat type numeric,
  alter column unit_price_after_vat type numeric,
  alter column line_subtotal_before_vat type numeric,
  alter column line_discount_input_value type numeric,
  alter column line_discount_amount_before_vat type numeric,
  alter column line_total_after_line_discount_before_vat type numeric,
  alter column vat_rate type numeric,
  alter column vat_amount type numeric,
  alter column line_total_after_vat type numeric;
