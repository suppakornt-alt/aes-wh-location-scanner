-- VMI publication destination. The WH Apps Script calls the single RPC below;
-- its four inserts share one PostgreSQL transaction. Customer access policies
-- will be added with the customer application after its identity model exists.
create table public.vmi_abr_shipments (
  wh_abr_id uuid primary key,
  vmi_base_id uuid not null,
  abr_num text not null unique,
  replaces_wh_abr_id uuid,
  mou_code text,
  quotation_record_id uuid,
  quotation_number_snapshot text,
  quotation_date_snapshot date,
  quotation_version_token text,
  customer_id text not null,
  customer_name_snapshot text not null,
  customer_address_snapshot text,
  source_quotation_discount_amount_before_vat numeric(18,2),
  picking_note_snapshot text,
  delivery_address_snapshot text not null,
  delivery_note_snapshot text,
  delivery_document_date date not null,
  departed_at timestamptz not null,
  departed_by text not null,
  publication_request_id uuid not null unique,
  publication_payload_hash text not null,
  status text not null default 'DEPARTED' check (status = 'DEPARTED'),
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.vmi_abr_lines (
  vmi_base_item_id uuid primary key,
  wh_abr_id uuid not null references public.vmi_abr_shipments(wh_abr_id),
  vmi_base_id uuid not null,
  source_line_record_id uuid,
  line_number integer not null,
  product_mode text,
  product_code text not null,
  product_name_snapshot text not null,
  product_type_snapshot text,
  brand_snapshot text,
  unit text,
  target_quantity integer not null check (target_quantity > 0),
  sku_note text,
  price_entered numeric(18,2),
  price_input_basis text,
  unit_price_before_vat numeric(18,2),
  unit_price_after_vat numeric(18,2),
  line_subtotal_before_vat numeric(18,2),
  line_discount_type text,
  line_discount_input_value numeric(18,4),
  line_discount_amount_before_vat numeric(18,2),
  line_total_after_line_discount_before_vat numeric(18,2),
  vat_rate numeric(9,4),
  vat_amount numeric(18,2),
  line_total_after_vat numeric(18,2),
  unique (wh_abr_id, vmi_base_item_id)
);
create table public.vmi_items (
  consignment_item_id uuid primary key,
  wh_abr_id uuid not null references public.vmi_abr_shipments(wh_abr_id),
  vmi_base_item_id uuid not null,
  lot_num text not null,
  serial_num text not null unique check (serial_num ~ '^[A-Z0-9]{10}$'),
  inventory_status text not null default 'READY_TO_SHIP'
    check (inventory_status in ('READY_TO_SHIP', 'RECEIVED')),
  shipped_at timestamptz not null,
  received_at timestamptz,
  received_by_user_id text,
  received_by_email text,
  registered_at timestamptz,
  registered_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (wh_abr_id, vmi_base_item_id)
    references public.vmi_abr_lines(wh_abr_id, vmi_base_item_id)
);
create table public.vmi_item_qc (
  qc_record_id uuid primary key,
  consignment_item_id uuid not null unique references public.vmi_items(consignment_item_id),
  qc_type text not null check (qc_type = 'TIRE'),
  result text not null check (result = 'PASSED'),
  qc_note text,
  manufacturing_week_year text check (manufacturing_week_year ~ '^[0-9]{4}$'),
  tire_overall_diameter numeric(10,2),
  tire_section_width numeric(10,2),
  tire_treads_num integer,
  tire_weight numeric(10,2),
  tire_wear_bar_1 numeric(10,2) not null,
  tire_wear_bar_2 numeric(10,2) not null,
  tire_wear_bar_3 numeric(10,2) not null,
  tire_wear_bar_4 numeric(10,2) not null,
  tire_wear_bar_average numeric(10,2) not null,
  tire_skid_depth_1 numeric(10,2) not null,
  tire_skid_depth_2 numeric(10,2) not null,
  tire_skid_depth_3 numeric(10,2) not null,
  tire_skid_depth_4 numeric(10,2) not null,
  tire_skid_depth_average numeric(10,2) not null,
  checked_at timestamptz not null,
  checked_by text not null
);
alter table public.vmi_abr_shipments enable row level security;
alter table public.vmi_abr_lines enable row level security;
alter table public.vmi_items enable row level security;
alter table public.vmi_item_qc enable row level security;
revoke all on public.vmi_abr_shipments, public.vmi_abr_lines,
  public.vmi_items, public.vmi_item_qc from anon, authenticated;

-- service_role only: a replay is accepted solely for the same ABR, request,
-- and frozen hash. The unique keys prevent duplicate SN or ABR publication.
create function public.publish_vmi_batch(p_payload jsonb, p_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  head jsonb := p_payload->'shipment';
  abr_id uuid := (head->>'wh_abr_id')::uuid;
  request_id uuid := (head->>'publication_request_id')::uuid;
  previous record;
  line_count integer := jsonb_array_length(p_payload->'lines');
  item_count integer := jsonb_array_length(p_payload->'items');
  qc_count integer := jsonb_array_length(p_payload->'qc');
begin
  if p_payload->>'schema_version' <> '1' or head is null or p_hash !~ '^[0-9a-f]{64}$'
    or line_count < 1 or item_count < 1 or qc_count <> item_count then
    raise exception 'Invalid VMI publication batch';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(abr_id::text));
  select publication_request_id, publication_payload_hash into previous
    from public.vmi_abr_shipments where wh_abr_id = abr_id;
  if found then
    if previous.publication_request_id <> request_id or previous.publication_payload_hash <> p_hash then
      raise exception 'ABR already published with different payload';
    end if;
  else
    insert into public.vmi_abr_shipments
      select (jsonb_populate_record(null::public.vmi_abr_shipments,
        head || jsonb_build_object('publication_payload_hash', p_hash,
          'status', 'DEPARTED', 'published_at', now(), 'created_at', now(), 'updated_at', now()))).*;
    insert into public.vmi_abr_lines
      select (jsonb_populate_record(null::public.vmi_abr_lines, entry)).*
      from jsonb_array_elements(p_payload->'lines') entry;
    insert into public.vmi_items
      select (jsonb_populate_record(null::public.vmi_items,
        entry || jsonb_build_object('created_at', now(), 'updated_at', now()))).*
      from jsonb_array_elements(p_payload->'items') entry;
    insert into public.vmi_item_qc
      select * from jsonb_populate_recordset(null::public.vmi_item_qc, p_payload->'qc');
  end if;
  return jsonb_build_object('supabase_batch_id', abr_id, 'payload_hash', p_hash,
    'shipment_count', 1, 'line_count', line_count, 'item_count', item_count,
    'qc_count', qc_count);
end;
$$;
revoke all on function public.publish_vmi_batch(jsonb,text) from public, anon, authenticated;
grant execute on function public.publish_vmi_batch(jsonb,text) to service_role;
