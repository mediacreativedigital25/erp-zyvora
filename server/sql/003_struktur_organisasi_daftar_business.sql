-- Zyvora Enterprise ERP — Blueprint Skema Supabase PostgreSQL
-- Modul: Struktur Organisasi > Fitur: Daftar Business
-- Catatan: JANGAN dijalankan ke database production sebelum mendapat persetujuan.
-- Menggunakan kembali tabel existing: public.tenants, public.businesses, public.branches, public.audit_logs.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Penambahan kolom transaksi historis pada public.businesses (tanpa duplikasi tabel)
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS historical_transaction_count INTEGER NOT NULL DEFAULT 0;

-- 2. Tabel sequence kode Business per Tenant (terpisah dari sequence Branch)
--    Format kode otomatis: BUS + KODE TENANT (mis. 001) + 3 DIGIT URUTAN (001, 002, ...) => BUS001001
CREATE TABLE IF NOT EXISTS public.business_code_sequences (
  tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  last_seq INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Fungsi atomik concurrency-safe untuk menghasilkan Kode Business berikutnya per Tenant
CREATE OR REPLACE FUNCTION public.next_business_code(p_tenant_id UUID)
RETURNS VARCHAR(20)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_tenant_code VARCHAR(32);
  v_short_tenant VARCHAR(10);
  v_max_existing INTEGER;
  v_next_seq INTEGER;
BEGIN
  SELECT tenant_code INTO v_tenant_code
  FROM public.tenants
  WHERE id = p_tenant_id;

  IF v_tenant_code IS NULL THEN
    RAISE EXCEPTION 'Tenant tidak ditemukan untuk pembuatan Kode Business.';
  END IF;

  -- Ekstrak digit inti Tenant (mis. TNT-001 -> 001)
  v_short_tenant := COALESCE(
    NULLIF(REGEXP_REPLACE(UPPER(v_tenant_code), '^TNT-?', ''), ''),
    '001'
  );
  IF LENGTH(v_short_tenant) < 3 AND v_short_tenant ~ '^\d+$' THEN
    v_short_tenant := LPAD(v_short_tenant, 3, '0');
  END IF;

  SELECT COALESCE(
    MAX(
      CASE
        WHEN business_code ~ ('^BUS' || v_short_tenant || '\d{3,}$')
        THEN SUBSTRING(business_code FROM LENGTH('BUS' || v_short_tenant) + 1)::INTEGER
        ELSE 0
      END
    ),
    0
  )
  INTO v_max_existing
  FROM public.businesses
  WHERE tenant_id = p_tenant_id;

  INSERT INTO public.business_code_sequences (tenant_id, last_seq, updated_at)
  VALUES (p_tenant_id, v_max_existing + 1, NOW())
  ON CONFLICT (tenant_id) DO UPDATE
  SET
    last_seq = GREATEST(public.business_code_sequences.last_seq, v_max_existing) + 1,
    updated_at = NOW()
  RETURNING last_seq INTO v_next_seq;

  RETURN 'BUS' || v_short_tenant || LPAD(v_next_seq::TEXT, 3, '0');
END;
$$;

-- 4. Proteksi database-level: Kode Business bersifat permanen & tidak boleh diubah manual
CREATE OR REPLACE FUNCTION public.prevent_business_code_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.business_code IS DISTINCT FROM OLD.business_code THEN
    RAISE EXCEPTION 'Kode Business bersifat permanen dan tidak dapat diubah manual (% -> %).',
      OLD.business_code, NEW.business_code;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_businesses_immutable_code ON public.businesses;
CREATE TRIGGER trg_businesses_immutable_code
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_business_code_update();

-- 5. Proteksi database-level: Business dengan transaksi historis atau Branch tidak boleh dihapus
CREATE OR REPLACE FUNCTION public.prevent_historical_business_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_branch_tx INTEGER := 0;
BEGIN
  IF COALESCE(OLD.historical_transaction_count, 0) > 0 THEN
    RAISE EXCEPTION 'Business "%" memiliki transaksi historis dan tidak dapat dihapus. Gunakan status INACTIVE.',
      OLD.business_code;
  END IF;

  SELECT COALESCE(SUM(historical_transaction_count), 0)
  INTO v_branch_tx
  FROM public.branches
  WHERE tenant_id = OLD.tenant_id AND business_id = OLD.id;

  IF v_branch_tx > 0 THEN
    RAISE EXCEPTION 'Business "%" memiliki cabang dengan transaksi historis dan tidak dapat dihapus. Gunakan status INACTIVE.',
      OLD.business_code;
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_businesses_protect_historical_delete ON public.businesses;
CREATE TRIGGER trg_businesses_protect_historical_delete
  BEFORE DELETE ON public.businesses
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_historical_business_delete();

-- 6. Penyelarasan kode awal seeded Business (001 -> BUS001001, 002 -> BUS001002) secara idempotent
INSERT INTO public.business_code_sequences (tenant_id, last_seq)
VALUES ('11111111-1111-4111-8111-111111111111', 2)
ON CONFLICT (tenant_id) DO UPDATE
SET last_seq = GREATEST(public.business_code_sequences.last_seq, 2);
