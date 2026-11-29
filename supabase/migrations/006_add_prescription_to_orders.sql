-- ─────────────────────────────────────────────────────────────────────────────
-- Migration 006: Add Prescription Attachment to Orders
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Add prescription columns to public.orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS prescription_url text,
  ADD COLUMN IF NOT EXISTS prescription_name text,
  ADD COLUMN IF NOT EXISTS prescription_type text;

-- 2. Create index on orders with prescription attachments if helpful
CREATE INDEX IF NOT EXISTS idx_orders_prescription_url ON public.orders(prescription_url) WHERE prescription_url IS NOT NULL;

-- 3. Set up Supabase Storage bucket for prescriptions if storage schema exists
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'prescriptions',
  'prescriptions',
  true,
  15728640, -- 15MB limit
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 15728640,
  allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

-- Storage RLS policy: allow public or authenticated viewing of prescription files
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'storage' AND tablename = 'objects') THEN
    DROP POLICY IF EXISTS "Public can view prescriptions" ON storage.objects;
    CREATE POLICY "Public can view prescriptions" ON storage.objects
      FOR SELECT USING (bucket_id = 'prescriptions');

    DROP POLICY IF EXISTS "Authenticated users can upload prescriptions" ON storage.objects;
    CREATE POLICY "Authenticated users can upload prescriptions" ON storage.objects
      FOR INSERT WITH CHECK (bucket_id = 'prescriptions' AND auth.role() = 'authenticated');
  END IF;
END $$;
