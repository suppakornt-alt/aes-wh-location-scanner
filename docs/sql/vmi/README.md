# VMI Supabase migrations

These SQL files document the migrations already applied to the live VMI
Supabase project. Keep their order when creating a fresh database:

1. `001_create_publication.sql`: four destination tables, RLS enabled, and
   the atomic `publish_vmi_batch` RPC.
2. `002_preserve_quotation_precision.sql`: commercial numeric values retain
   their source precision.
3. `003_source_line_id_text.sql`: upstream QT line reference is text.
4. `004_compound_line_id_text.sql`: the VMI product-line primary key and
   physical-item foreign key are compound text identifiers.

Do not rerun these on the existing project. The first migration shows the
original column types; the four files together describe its current schema.
Customer receiving and access-control migrations belong to the new VMI app.
