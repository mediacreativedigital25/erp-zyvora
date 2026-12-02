# Zyvora Enterprise ERP — Rencana Arsitektur & Implementasi Platform

Rencana terstruktur untuk membangun **Zyvora**, platform Enterprise ERP *all-in-one* berbasis arsitektur **Multi-Tenant, Multi-Lini Bisnis (LOB), Multi-Cabang, dan Multi-Domain** yang mendukung operasional bisnis **Jasa, Booking/Event, dan Produk Fisik** dalam satu ekosistem terintegrasi. Aplikasi berjalan penuh dengan backend Express terstruktur beserta cetak biru skema SQL siap migrasi ke **Supabase (PostgreSQL + RLS)**, penyimpanan media **Cloudflare R2**, dan hosting **Cloudflare Pages / Workers**.

---

## Keputusan Terkonfirmasi & Catatan Penting

> [!IMPORTANT]
> Seluruh keputusan desain, ruang lingkup modul, dan strategi backend berikut telah diselaraskan berdasarkan preferensi Anda serta referensi UI Zyvora ERP yang dilampirkan.

- **Arah Visual & UI/UX**: Mempertahankan identitas visual **Zyvora Enterprise ERP** sesuai referensi (`demo.zyvora.my.id`)—sidebar modul terstruktur, kartu filter terpisah, tabel operasional padat namun lega, warna primer teal profesional, serta kartu identitas tenant di bagian bawah sidebar—dengan penyempurnaan tipografi tabular, konsistensi elevasi tunggal, dan responsivitas penuh.
- **Ruang Lingkup Implementasi**: Membangun **seluruh modul inti dan modul tambahan *all-in-one* secara *end-to-end*** dilengkapi data demo realistis lintas lini bisnis (contoh tenant utama: *Hizaki Wedding Planner — Enterprise* dengan lini bisnis Wedding Organizer, Sewa Dekorasi/Properti, dan Merchandise Fisik).
- **Strategi Backend & Migrasi Cloud**: Menggunakan **Express API Server + penyimpanan terstruktur berbasis memori/JSON terpersisten** agar langsung dapat dijalankan dan diuji secara *real-time*, disertai **skema SQL Supabase lengkap (beserta Row-Level Security)**, kontrak *presigned URL* **Cloudflare R2**, dan pola *middleware* **Cloudflare Workers** untuk resolusi *multi-domain*.
- **Modul Tambahan All-in-One Terpilih**:
  1. **Multi-Level Approval Workflow** (Expense Claim, Purchase Order, Diskon Khusus Sales Order).
  2. **Purchasing & Account Payable** (Master Vendor, Purchase Order, Tagihan Vendor).
  3. **CRM Leads & Quotation** (Pipeline prospek hingga penawaran harga yang bisa dikonversi menjadi Sales Order).
  4. **Client Portal** (Tautan pelacakan publik ber-token untuk pelanggan memantau jadwal Booking, PIC/Armada, progres order, dan status invoice).
- **Mesin Faktur & Laporan Carbone (`carbone.io`)**: Pencetakan Faktur (*Print Invoice*), *Order Sheet*, dan ekspor Laporan (*Reporting* Omzet, Cost Ratio, AR Aging) menggunakan arsitektur templat berbasis JSON ala **Carbone** (mendukung tag `{d.*}`, konversi PDF/XLSX/DOCX, manajemen templat per tenant, serta *Render Bridge* API yang terhubung ke Carbone Cloud/Self-Hosted saat token dikonfigurasi).

---

## 1. Konsep Inti & Ekosistem Multi-Dimensi

### Empat Pilar Isolasi & Skalabilitas Zyvora

Platform ini dirancang agar satu infrastruktur kode mampu melayani banyak perusahaan (Tenant) dengan struktur organisasi kompleks tanpa kebocoran data:

1. **Multi-Tenant (`tenant_id`)**: Setiap data bisnis terisolasi per penyewa (contoh: *Hizaki Wedding Planner*, *Nusa Logistics & Event*). Mendukung *tenant switching* khusus Super Admin.
2. **Multi-Domain (`custom_domain` / `subdomain`)**: Resolusi tenant otomatis di lapisan *edge* (Cloudflare Workers) berdasarkan *hostname* permintaan (misal `demo.zyvora.my.id`, `erp.hizakiwedding.com`).
3. **Multi-Cabang (`branch_id`)**: Operasional terpisah per lokasi fisik (`BR-01 Jakarta HQ`, `BR-02 Bandung`, `BR-03 Surabaya`) untuk stok gudang, kas/bank cabang, penugasan armada, dan filter laporan.
4. **Multi-Lini Bisnis / Line of Business (`lob_id`)**: Memisahkan pendapatan, HPP, dan beban per unit bisnis (misal: *Jasa Wedding & Event*, *Rental Armada & Dekorasi*, *Retail Produk Fisik*) sehingga **Omzet & Cost Ratio per Lini** dapat dihitung secara presisi.

### Persona Pengguna

- **Super Admin (Pemilik Platform Zyvora)**: Mengelola daftar tenant, paket langganan, verifikasi *custom domain*, pemantauan penggunaan lintas tenant, dan akses audit.
- **Tenant Admin / Direktur Operasional (C-Level)**: Memantau Dashboard eksekutif, profitabilitas per LOB, approval tingkat akhir, serta pengaturan cabang dan domain.
- **Tim Sales & Event Coordinator**: Mengelola CRM Leads, membuat Sales Order (Barang/Jasa/Booking), dan menjadwalkan PIC serta Armada di Booking Management.
- **Tim Gudang & Pengadaan (Inventory & Purchasing)**: Mengelola katalog produk barang/jasa, SO Picking, SO Receive, Purchase Order, dan stok cabang.
- **Finance & Accounting**: Memantau Account Receivable, Receive Payment (DP/TOP/Gateway), Cash Transaction, Account Payable, dan verifikasi Claim Expense.
- **HR & General Affairs (HR/GA)**: Mengatur karyawan beserta pembagian **Cost Center per LOB (%)**, aset perusahaan, dan kesiapan Armada/Kendaraan.
- **Pelanggan Eksternal (Client)**: Mengakses **Client Portal** melalui tautan unik untuk melihat status booking dan rincian pembayaran.

---

## 2. Pengalaman Pengguna (UX) & Desain Visual

### Identitas Visual & Tata Letak (Mengacu Referensi Zyvora ERP)

- **Struktur Ruang Kerja**:
  - **Sidebar Kiri (260px, dapat diciutkan)**: Logo Zyvora Enterprise ERP di puncak, daftar menu *MODUL ERP* berikon dengan akordeon grup yang rapi, serta **Kartu Tenant Aktif** di bagian bawah (`ID: HZK · ENTERPRISE`, `Hizaki Wedding Planner`) lengkap dengan tombol cepat *Switch Tenant / Super Admin* (bila memiliki hak akses).
  - **Top Header Bar**: Tombol toggle sidebar di kiri, nama cabang/konteks aktif secara ringkas, ikon notifikasi approval/jatuh tempo yang fungsional (membuka panel daftar tugas tertunda), serta avatar inisial pengguna untuk profil & ganti peran (*role preview*).
  - **Kanvas Utama**: Breadcrumb navigasi (`Zyvora > Sales > Sales Order`) di atas, diikuti kartu filter terstruktur (2 kolom form dengan tombol `Filter` & `Reset`), barisan tombol aksi operasional (`+ Tambah`, `Cetak`, pencarian tabel, batas baris), dan tabel data beresolusi tinggi dengan kolom aksi ikon cepat (`Detail`, `Cetak`, `Edit`, `Hapus`).
- **Palet Warna & Disiplin Kontras (60-30-10)**:
  - **60% Kanvas Netral**: `#F4F7FA` (latar utama bersih) dan `#FFFFFF` (permukaan kartu dan tabel).
  - **30% Permukaan Struktural**: Garis batas halus `#E2E8F0`, teks utama `#0F172A`, teks sekunder `#64748B`, dan sorotan menu aktif `#EFF6FF` / `#E0F2FE`.
  - **10% Aksen Utama**: Teal Eksekutif Zyvora `#0D5C7A` (hover `#09465E`) untuk tombol aksi primer dan fokus input, dipadukan dengan semantik status terkendali: Biru/Cyan `#0284C7` (Open/Service), Hijau `#16A34A` (Lunas/Approved/Ready), Amber `#D97706` (DP/Pending/On Duty), dan Merah `#DC2626` (Overdue/Rejected/Maintenance).
- **Tipografi & Disiplin Angka**:
  - *Display & UI*: `Plus Jakarta Sans` (bobot 500–700) untuk keterbacaan tabel dan hierarki judul yang tegas.
  - *Kode, Nomor Dokumen & Nominal*: `JetBrains Mono` / angka tabular (`tabular-nums`) untuk Nomor SO (`SO00420261100002`), Kode Customer 5 karakter (`QPMR9`), nominal Rupiah, persentase Cost Ratio, dan jarak HQ.
- **Konsistensi Antar-Halaman**: Setiap halaman daftar menggunakan pola 3 lapis yang seragam: *(1) Header & Breadcrumb -> (2) Panel Filter Multi-Kriteria -> (3) Toolbar Aksi & Tabel Data Interaktif*, sementara pembuatan/edit transaksi menggunakan *Drawer/Modal terstruktur* atau halaman formulir multi-bagian agar pengguna tidak kehilangan konteks.

### Alur Pengguna Utama (End-to-End Flow)

1. **Alur Prospek hingga Tagihan Lunas**:
   - *CRM Lead* -> buat *Quotation* -> konversi ke *Sales Order* (pilih tipe `Goods`, `Service`, atau `Booking`).
   - Jika tipe `Booking`: otomatis muncul di **Booking Management** untuk penentuan PIC kru, jadwal acara, dan alokasi Armada dari modul GA.
   - Jika tipe `Goods`: masuk antrean **Sales Order Picking** (potong stok gudang cabang) -> **Sales Order Receive** (konfirmasi serah terima) -> **Print Invoice**.
   - Invoice otomatis tercatat di **Account Receivable > List Invoice** -> diproses lewat **Receive Payment** (DP / Pelunasan TOP / Cash / Transfer / Payment Gateway) -> saldo otomatis masuk ke akun Kas/Bank di **Cash Management**.
2. **Alur Cost Center HR ke Cost Ratio per Lini Bisnis**:
   - Di **HR > Employee**, setiap karyawan ditetapkan alokasi **Cost Center Lini Bisnis** (total 100%, misal: *60% Wedding Organizer, 40% Sewa Dekorasi*).
   - Saat karyawan mengajukan **Cash Management > Claim Expense** (misal biaya perjalanan/operasional Rp 1.000.000 beserta bukti foto), sistem dapat menggunakan alokasi otomatis berdasarkan Cost Center karyawan tersebut (atau override manual ke LOB tertentu).
   - Pengajuan masuk ke **Approval Center** -> setelah disetujui, **Cash Transaction** keluar tercatat di kas/bank yang dipilih -> laporan **Reporting > Cost Ratio per Lini** langsung terbarui (`Total Biaya LOB / Omzet LOB × 100%`).

---

## 3. Keputusan Produk & Trade-Off Arsitektural

- **Keputusan 1: Kode Customer 5 Karakter Acak & Imutabel + Kalkulasi Jarak HQ**
  - *Pendekatan*: Saat Master Customer dibuat, backend membangkitkan kode alfanumerik unik 5 karakter (`^[A-Z0-9]{5}$`, menghindari karakter ambigu seperti `O`/`0` atau `I`/`1`, contoh `QPMR9`) dan menguncinya secara permanen (`readOnly` di UI, ditolak bila diubah di API). Estimasi jarak dari HQ cabang dihitung otomatis menggunakan rumus Haversine dari koordinat cabang HQ ke koordinat pelanggan (atau input manual jarak km yang tervalidasi) untuk membantu kalkulasi ongkos kirim dan mobilisasi armada.
  - *Mengapa*: Menjaga integritas referensi silang antar SO, Invoice, dan Client Portal bahkan jika nama pelanggan berubah.

- **Keputusan 2: Model Produk Hibrida (Barang Fisik vs Jasa/Paket)**
  - *Pendekatan*: Satu entitas `products` dengan discriminator `product_type` (`GOODS` | `SERVICE` | `BOOKING_PACKAGE`) dan `lob_id`. Produk `GOODS` melacak stok per cabang (`branch_stocks`) dan memicu proses Picking; produk `SERVICE` / `BOOKING_PACKAGE` menonaktifkan stok gudang namun mewajibkan durasi, kebutuhan PIC, dan opsi armada.
  - *Mengapa*: Menghindari duplikasi modul katalog dan memudahkan pembuatan Sales Order campuran (misalnya sewa jasa WO sekaligus beli suvenir fisik dalam satu invoice).

- **Keputusan 3: Cost Center Karyawan Multi-LOB pada HR & Claim Expense**
  - *Pendekatan*: Tabel relasi `employee_cost_centers` menyimpan bobot persentase (`weight_pct`, total harus `100%`) antara karyawan dan beberapa `line_of_business`. Saat Claim Expense atau komponen gaji dibukukan, sistem memecah entri jurnal biaya (*cost ledger split*) secara proporsional atau per LOB spesifik.
  - *Mengapa*: Dalam bisnis multi-lini, satu staf operasional sering menangani beberapa lini sekaligus. Tanpa pembobotan ini, satu lini akan terlihat terlalu boros dan lini lain terlihat terlalu untung.

- **Keputusan 4: Prototipe Operasional Express + Blueprint Migrasi Supabase/R2/Cloudflare**
  - *Pendekatan*: Server Express internal mengeksekusi seluruh logika bisnis, validasi, RBAC, dan persistensi data demo secara penuh di port 3000, sambil menyertakan modul **System Architecture & Migration Kit** berisi SQL DDL PostgreSQL/Supabase (lengkap dengan indeks & RLS policy), pola *Presigned Upload* Cloudflare R2, dan kode *Edge Tenant Router* Cloudflare Workers.
  - *Mengapa*: Memastikan platform dapat langsung diuji coba secara fungsional tanpa hambatan kredensial eksternal, sekaligus siap dipindahkan ke produksi Supabase + Cloudflare tanpa merombak struktur data.

- **Keputusan 5: Generasi Faktur & Laporan Deklaratif dengan Carbone**
  - *Pendekatan*: Backend Zyvora mengekspor seluruh data Faktur dan Laporan dalam format JSON terstruktur yang dipetakan ke placeholder **Carbone** (`{d.invoiceNo}`, `{#d.items}...{/d.items}`, `{d.total:formatC}`). Server menyediakan **Carbone Render Bridge** yang otomatis memanggil `POST https://api.carbone.io/render/{templateId}` (`convertTo: "pdf" | "xlsx" | "docx"`) apabila `CARBONE_API_TOKEN` disetel di server, sekaligus menyediakan *Built-in Template Previewer, JSON Schema Inspector, & Native Print/XLSX-CSV Fallback* apabila token Carbone belum dipasang.
  - *Mengapa*: Dalam ekosistem multi-tenant dan multi-brand, setiap tenant membutuhkan kop surat, tata letak faktur, dan format Excel laporan yang berbeda. Carbone memisahkan desain dokumen (Word/Excel/HTML) dari kode backend sehingga tenant cukup mengunggah templat ke Cloudflare R2 dan mengisi `templateId`.

---

## 4. Arsitektur Teknis & Strategi Data

### Diagram Arsitektur Produksi Target & Prototipe Terintegrasi

```
┌────────────────────────────────────────────────────────────────────────────┐
│                   EDGE & CLIENT LAYER (Cloudflare Pages / Browser)         │
│  [erp.hizaki.com]  [demo.zyvora.my.id]  [portal.zyvora.my.id/track/:token] │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ Hostname / JWT / Client Token
                                ▼
┌────────────────────────────────────────────────────────────────────────────┐
│              CLOUDFLARE WORKER / EXPRESS API GATEWAY (:3000)               │
│  ┌──────────────────────┐  ┌─────────────────────┐  ┌───────────────────┐  │
│  │ Multi-Domain Tenant  │  │ RBAC & Super Admin  │  │ Business Engines  │  │
│  │ Resolver Middleware  │  │ Guard + Audit Trail │  │ SO · AR · Cost%   │  │
│  └──────────────────────┘  └─────────────────────┘  └─────────┬─────────┘  │
│  ┌────────────────────────────────────────────────────────────▼─────────┐  │
│  │ Carbone Document & Reporting Bridge (JSON Payload -> PDF/XLSX/DOCX)  │  │
│  └────────────────────────────┬───────────────────────────────┬─────────┘  │
└───────────────────────────────┼───────────────────────────────┼────────────┘
               │ SQL / RLS      │ Presigned R2                  │ Carbone API
               ▼                ▼                               ▼
┌──────────────────────┐ ┌──────────────────────────┐ ┌──────────────────────┐
│  DATA (Supabase PG)  │ │   MEDIA (Cloudflare R2)  │ │   CARBONE ENGINE     │
│ • tenants, domains   │ │ • /expenses/{receipt}    │ │ • Template (.docx/   │
│ • branches, LOBs     │ │ • /products/{img}        │ │   .xlsx/.html)       │
│ • customers, SO      │ │ • /templates/*.docx|xlsx │ │ • {d.*} Tag Binding  │
│ • ar_invoices, cash  │ │ • /invoices/rendered.pdf │ │ • Render PDF / XLSX  │
│ • hr_cost_centers    │ └──────────────────────────┘ └──────────────────────┘
└──────────────────────┘
```

### Struktur Modul Menu Lengkap Platform Zyvora

1. **Dashboard**: Ringkasan KPI Omzet Bulan Berjalan, Total Piutang Belum Lunas (AR), Cost Ratio Gabungan, Jumlah Booking Aktif Minggu Ini, Grafik Omzet vs Biaya per Lini Bisnis, serta Antrean Approval & Jatuh Tempo.
2. **Sales**:
   - *CRM Leads & Quotation*: Manajemen prospek, nilai estimasi, status negosiasi, penawaran harga, dan konversi 1-klik ke Sales Order.
   - *Customers Directory (Master Customers)*: Profil lengkap, alamat terstruktur, **Customer Code 5-karakter acak imutabel**, koordinat/jarak estimasi dari HQ (km), dan histori transaksi.
   - *Sales Order*: Pembuatan & filter SO (Branch, Order Date, Customer, Order Number, Order Type: Goods/Service/Booking, LOB, Status). Mendukung cetak Order Sheet & Order Receipt.
   - *Booking Management*: Jadwal acara/jasa khusus SO bertipe Booking, penugasan **PIC Utama & Kru**, pemilihan **Armada/Kendaraan (GA)**, lokasi acara, serta status persiapan.
   - *Sales Order Picking*: Daftar pengambilan barang gudang untuk SO bertipe Goods (mengurangi stok cabang secara terkontrol).
   - *Sales Order Receive*: Konfirmasi serah terima barang/penyelesaian jasa kepada pelanggan beserta catatan penerima.
   - *Print Invoice (Carbone Powered)*: Pratinjau faktur resmi siap cetak (mode dengan/tanpa harga, faktur DP/Pelunasan, *Order Sheet*, tautan Client Portal) dengan pemilih **Templat Carbone**, inspeksi *JSON Payload* `{d.*}`, dan tombol *Render & Download via Carbone* (`PDF` / `DOCX`).
3. **Inventory**:
   - *Products & Services*: CRUD katalog terpadu (Produk Fisik ber-SKU & stok cabang vs Jasa/Paket tanpa stok dengan durasi & HPP standar).
   - *Categories & LOB Mapping*: Pengelompokan kategori barang/jasa yang terikat ke Lini Bisnis.
   - *Stock Movement & Transfer*: Mutasi stok masuk, keluar (picking), penyesuaian opname, dan transfer antar-cabang.
4. **Purchasing & AP** *(All-in-One Supply Chain)*:
   - *Vendors & Purchase Orders*: Pengadaan barang ke vendor atau sub-vendor acara, terhubung ke Approval jika melebihi limit.
   - *Account Payable (Tagihan Vendor)*: Pencatatan hutang dagang dan pembayaran keluar ke vendor melalui Kas/Bank.
5. **Account Receivable (AR)**:
   - *List Invoice*: Daftar invoice dari modul Sales yang berstatus `UNPAID`, `PARTIAL (DP)`, atau `OVERDUE` beserta umur piutang.
   - *Receive Payment*: Formulir penerimaan pembayaran mendukung skema **DP (Down Payment)**, **TOP (Term of Payment / Termin)**, **Cash**, **Bank Transfer**, dan **Payment Gateway** (VA/QRIS simulasi *callback*), yang otomatis memperbarui saldo Invoice dan Kas/Bank.
6. **Cash Management**:
   - *Cash & Bank Accounts*: Daftar rekening kas kecil cabang dan rekening bank tenant beserta mutasi saldo *real-time*.
   - *Cash Transaction*: Pencatatan kas masuk dan kas keluar manual maupun otomatis dari AR/AP/Expense dengan pemilihan sumber kas/bank.
   - *Claim Expense*: Pengajuan klaim biaya karyawan (termasuk lampiran bukti berorientasi R2) dengan **alokasi Cost Center LOB** (otomatis dari profil HR karyawan atau pilihan khusus) sebelum dikirim ke Approval.
7. **Approval**:
   - *Approval Center*: Kotak masuk persetujuan berjenjang (Manager Cabang -> Finance/Direktur) untuk **Claim Expense**, **Purchase Order**, dan **Diskon Khusus Sales Order**, lengkap dengan riwayat catatan keputusan.
8. **Human Resources (HR/SDM)**:
   - *Employees & Cost Center Allocation*: Data karyawan, jabatan, cabang asal, gaji pokok/tunjangan, dan tabel pembagian **Cost Center Multi-LOB** (validasi total 100%) yang menjadi dasar kalkulasi beban per lini bisnis.
   - *Attendance & Payroll Distribution*: Ringkasan absensi dan simulasi distribusi beban gaji bulanan ke setiap Lini Bisnis.
9. **General Affairs (GA)**:
   - *Fleet / Armada Management*: Daftar kendaraan operasional (plat nomor, kapasitas, cabang, status `AVAILABLE` / `ON BOOKING` / `MAINTENANCE`) yang dapat langsung dipilih di modul Booking Management.
   - *Company Assets & Maintenance*: Inventaris aset tetap (kamera, sound system, properti tenda, komputer) dan jadwal perawatan.
10. **Reporting (Carbone Export Ready)**:
    - *Omzet Analysis*: Laporan omzet yang dapat dipecah berdasarkan **Lini Bisnis (LOB)**, **Sales PIC**, **Cabang**, dan **Periode Tanggal**, dilengkapi ekspor **Carbone Report (`PDF` / `XLSX` / `CSV`)** dan *JSON payload preview*.
    - *Cost Ratio per Lini Bisnis*: Tabel & grafik perbandingan `Omzet LOB vs HPP + Alokasi Beban HR Cost Center + Claim Expense` menghasilkan **Cost Ratio (%)** dan **Margin Kontribusi** per LOB yang dapat dirender menjadi laporan eksekutif via Carbone.
    - *Financial & Operational Summary*: Laporan AR Aging, Arus Kas per Akun, dan Utilisasi Armada/Booking dengan pemetaan templat laporan Carbone.
11. **Client Portal**:
    - Tampilan halaman publik tanpa login berbasis token (`#/portal/:orderToken`) yang menampilkan status Booking, nama PIC & Armada yang bertugas, progres pengiriman/persiapan, serta status Invoice & riwayat pembayaran DP/Pelunasan (termasuk unduh salinan faktur).
12. **Master & Tenant Settings**:
    - Pengaturan Profil Tenant, Manajemen Cabang (termasuk koordinat HQ untuk kalkulasi jarak customer), Manajemen Lini Bisnis (LOB), Konfigurasi **Custom Domain**, Manajemen **Templat Dokumen Carbone** (ID templat per jenis dokumen: Invoice, Order Sheet, Laporan Omzet/Cost Ratio + pratinjau variabel `{d.*}`), dan Manajemen Pengguna & Role (RBAC).
13. **Menu Khusus Super Admin**:
    - *Tenant Registry & Provisioning*: Buat tenant baru, ubah status aktif/suspend, atur paket (`Starter`, `Pro`, `Enterprise`), dan fitur **Switch Active Tenant** untuk inspeksi langsung.
    - *Multi-Domain Routing Console*: Pemetaan domain kustom ke `tenant_id` beserta status verifikasi DNS/SSL Cloudflare.
    - *Supabase & R2 Migration Blueprint*: Penampil & pengunduh skema SQL PostgreSQL (DDL + RLS Policies), kontrak presigned R2, dan worker script.

### Pemetaan State & Pengamanan Sistem

- **Isolasi Tenant & Kontrol Akses Sisi Server**: Setiap rute `/api/*` memvalidasi `tenant_id` dan peran pengguna dari sesi aktif di server sehingga manipulasi parameter cabang atau tenant dari browser tidak dapat mengakses data penyewa lain.
- **Query Terparameterisasi & Validasi Input Ketat**: Seluruh mutasi (kode customer 5 karakter imutabel, pembagian persentase Cost Center harus tepat 100%, nominal pembayaran AR tidak boleh melebihi sisa tagihan) divalidasi di backend sebelum mengubah state.
- **Kerahasiaan Kredensial & Batas Upload Media**: Kredensial produksi (Supabase Service Role Key, Cloudflare R2 Secret Access Key, Carbone API Token `CARBONE_API_TOKEN`, dan Payment Gateway Secret) dirancang agar hanya disimpan pada environment server (`process.env`) dan tidak pernah diekspos ke bundle browser klien.

---

## 5. Rencana Tahapan Eksekusi (Setelah Disetujui)

1. **Fondasi Data, Server API & Carbone Render Bridge**: Menyusun tipe data terpadu, skema SQL Supabase/R2 blueprint (termasuk tabel `document_templates` untuk Carbone), data *seed* realistis (multi-tenant, multi-cabang, multi-LOB), serta server Express dengan endpoint lengkap termasuk `/api/carbone/render` dan `/api/carbone/templates`.
2. **Kerangka UI Zyvora & Navigasi Konsisten**: Membangun Shell utama (Sidebar akordeon, Kartu Tenant, Top Header dengan Notifikasi Approval & Role/Tenant Switcher, Breadcrumb, dan komponen tabel/filter standar Zyvora).
3. **Implementasi Modul Inti Operasional**: Dashboard, Sales (Customers 5-char + HQ km, CRM/Quotation, Sales Order, Booking Management + PIC/Armada, Picking, Receive, Print Invoice terintegrasi Carbone), Inventory (Goods/Service, Category, Stock), dan GA (Armada & Aset).
4. **Implementasi Modul Keuangan, SDM, Approval & Reporting Carbone**: Account Receivable (Unpaid Invoices, Receive Payment DP/TOP/Gateway), Cash Management (Kas/Bank, Cash Tx, Claim Expense), HR (Employees & Multi-LOB Cost Center %), Purchasing/AP, Approval Center, dan Reporting (Omzet & Cost Ratio per LOB dengan ekspor Carbone PDF/XLSX/JSON).
5. **Implementasi Client Portal, Tenant Settings (Carbone Template Manager) & Super Admin**: Halaman publik Client Portal, pengaturan Multi-Domain, Cabang, & Templat Carbone, Konsol Super Admin, serta verifikasi kompilasi dan uji alur end-to-end.
