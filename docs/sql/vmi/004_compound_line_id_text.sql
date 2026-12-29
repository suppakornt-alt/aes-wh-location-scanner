-- QT VmiBaseService builds vmi_base_item_id as baseId + ':' + line_record_id.
-- Preserve that full identifier in both the line primary key and item FK.
alter table public.vmi_items
  drop constraint vmi_items_wh_abr_id_vmi_base_item_id_fkey;
alter table public.vmi_abr_lines
  alter column vmi_base_item_id type text using vmi_base_item_id::text;
alter table public.vmi_items
  alter column vmi_base_item_id type text using vmi_base_item_id::text;
alter table public.vmi_items
  add constraint vmi_items_wh_abr_id_vmi_base_item_id_fkey
  foreign key (wh_abr_id, vmi_base_item_id)
  references public.vmi_abr_lines (wh_abr_id, vmi_base_item_id);
