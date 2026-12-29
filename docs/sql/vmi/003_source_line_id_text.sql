-- QT source_line_record_id is an upstream line identifier, not a UUID.
-- Preserve the full value. The separate vmi_base_item_id is a compound
-- identifier and is converted to text by the next migration.
alter table public.vmi_abr_lines
  alter column source_line_record_id type text using source_line_record_id::text;
