import type { NextFunction, Request, Response } from 'express';
import { hasMenuPermission, resolveAuthenticatedActor, type ActorContext } from './authContext';
import type { CrudAction } from './permissionsCatalog';

export interface CrudRule {
  menus: string[];
  action: CrudAction;
  /** Optional fallback menu IDs allowed for read-only lookups on GET */
  lookupMenus?: string[];
}

const ACTION_LABEL: Record<CrudAction, string> = {
  create: 'Tambah (Create)',
  read: 'Lihat (Read)',
  update: 'Ubah (Update)',
  delete: 'Hapus (Delete)',
};

const PRODUCT_READER_MENUS = [
  'prod-produk',
  'prod-kendaraan',
  'prod-harga',
  'inv-ringkasan',
  'inv-penerimaan',
  'inv-pengeluaran',
  'inv-transfer',
  'inv-penyesuaian',
  'inv-opname',
  'inv-valuation',
  'sales-penawaran',
  'sales-pesanan',
  'sales-faktur',
  'sales-pengiriman',
  'purch-permintaan',
  'purch-pesanan',
  'purch-penerimaan',
  'purch-tagihan',
  'purch-retur',
  'ops-kalender',
  'ops-jadwal',
  'ops-resource',
  'ops-checkin',
  'ops-penyelesaian',
];

const CUSTOMER_READER_MENUS = [
  'crm-pelanggan',
  'crm-prospek',
  'crm-aktivitas',
  'crm-followup',
  'sales-penawaran',
  'sales-pesanan',
  'sales-faktur',
  'sales-pengiriman',
  'ops-kalender',
  'ops-jadwal',
  'ops-checkin',
  'ops-penyelesaian',
  'fin-penerimaan-pembayaran',
  'fin-piutang',
];

const WAREHOUSE_READER_MENUS = [
  'inv-gudang',
  'inv-ringkasan',
  'inv-penerimaan',
  'inv-pengeluaran',
  'inv-transfer',
  'inv-penyesuaian',
  'inv-opname',
  'inv-valuation',
  'sales-penawaran',
  'sales-pesanan',
  'sales-faktur',
  'sales-pengiriman',
  'purch-permintaan',
  'purch-pesanan',
  'purch-penerimaan',
];

const EMPLOYEE_READER_MENUS = [
  'hr-karyawan',
  'hr-departemen',
  'hr-jabatan',
  'hr-kehadiran',
  'hr-cuti',
  'hr-penggajian',
  'ops-kalender',
  'ops-jadwal',
  'ops-resource',
  'ops-checkin',
  'ops-penyelesaian',
  'sales-penawaran',
  'sales-pesanan',
  'crm-aktivitas',
  'crm-followup',
];

const ALL_BUSINESS_READ_MENUS = [
  'bm-pb-profile',
  'bm-pb-mapping',
  'bm-pb-branches',
  'bm-pb-tax-config',
  'prod-produk',
  'prod-kendaraan',
  'fin-kas-bank',
  'fin-penerimaan-pembayaran',
  'fin-pembayaran-hutang',
  'fin-pengeluaran-operasional',
  'fin-piutang',
  'fin-utang',
  'fin-transfer-dana',
  'acc-daftar-akun',
  'acc-jurnal-umum',
  'acc-aset-tetap',
  'sales-penawaran',
  'sales-pesanan',
  'sales-faktur',
  'purch-permintaan',
  'purch-pesanan',
  'purch-tagihan',
];

function methodToDefaultAction(method: string): CrudAction {
  const m = method.toUpperCase();
  if (m === 'GET' || m === 'HEAD') return 'read';
  if (m === 'POST') return 'create';
  if (m === 'PUT' || m === 'PATCH') return 'update';
  if (m === 'DELETE') return 'delete';
  return 'read';
}

function resolvePostAction(subPath: string): CrudAction {
  if (subPath.endsWith('/void') || subPath.endsWith('/cancel')) return 'delete';
  if (
    subPath.endsWith('/post') ||
    subPath.endsWith('/dispatch') ||
    subPath.endsWith('/complete') ||
    subPath.endsWith('/pay') ||
    subPath.endsWith('/dispose') ||
    subPath.endsWith('/reopen') ||
    subPath.endsWith('/adjust') ||
    subPath.endsWith('/reset-defaults') ||
    subPath.endsWith('/sync-finance') ||
    subPath.endsWith('/execute')
  ) {
    return 'update';
  }
  return 'create';
}

export function resolveMenuCrudRule(mountPrefix: string, req: Request): CrudRule | null {
  const method = req.method.toUpperCase();
  const subPath = (req.path || '/').toLowerCase();
  const defaultAction =
    method === 'POST' ? resolvePostAction(subPath) : methodToDefaultAction(method);

  switch (mountPrefix) {
    case '/api/business-identity': {
      if (subPath === '/businesses' || subPath === '/branding/document-context' || subPath === '/tax/snapshot') {
        if (method === 'GET') {
          return { menus: ['bm-pb-profile', 'bm-pb-tax-config'], lookupMenus: ALL_BUSINESS_READ_MENUS, action: 'read' };
        }
      }
      if (subPath.startsWith('/tax')) {
        return { menus: ['bm-pb-tax-config'], action: defaultAction };
      }
      return {
        menus: ['bm-pb-profile'],
        lookupMenus: method === 'GET' ? ALL_BUSINESS_READ_MENUS : undefined,
        action: defaultAction,
      };
    }

    case '/api/legal-entities':
      return { menus: ['bm-pb-profile', 'bm-pb-mapping'], action: defaultAction };

    case '/api/organization-structure': {
      if (subPath.startsWith('/branches')) {
        return {
          menus: ['bm-pb-branches', 'bm-pb-mapping'],
          lookupMenus: method === 'GET' ? ['inv-gudang', 'hr-karyawan', ...ALL_BUSINESS_READ_MENUS] : undefined,
          action: defaultAction,
        };
      }
      if (subPath.startsWith('/locations')) {
        return { menus: ['bm-pb-branches', 'bm-pb-mapping'], action: defaultAction };
      }
      if (subPath === '/businesses' || subPath === '/tree') {
        return {
          menus: ['bm-pb-mapping', 'bm-pb-branches', 'bm-pb-profile'],
          lookupMenus: method === 'GET' ? ALL_BUSINESS_READ_MENUS : undefined,
          action: defaultAction,
        };
      }
      return { menus: ['bm-pb-mapping'], action: defaultAction };
    }

    case '/api/warehouses':
      return {
        menus: ['inv-gudang'],
        lookupMenus: method === 'GET' ? WAREHOUSE_READER_MENUS : undefined,
        action: defaultAction,
      };

    case '/api/employees':
      return {
        menus: ['hr-karyawan'],
        lookupMenus: method === 'GET' ? EMPLOYEE_READER_MENUS : undefined,
        action: defaultAction,
      };

    case '/api/departments':
      return {
        menus: ['hr-departemen'],
        lookupMenus: method === 'GET' ? ['hr-karyawan', 'hr-jabatan', 'hr-penggajian'] : undefined,
        action: defaultAction,
      };

    case '/api/positions':
      return {
        menus: ['hr-jabatan'],
        lookupMenus: method === 'GET' ? ['hr-karyawan', 'hr-departemen', 'hr-penggajian'] : undefined,
        action: defaultAction,
      };

    case '/api/products': {
      if (subPath.startsWith('/categories')) {
        return {
          menus: ['prod-kategori'],
          lookupMenus: method === 'GET' ? ['prod-produk', 'prod-kendaraan', 'prod-harga'] : undefined,
          action: defaultAction,
        };
      }
      if (subPath.startsWith('/units')) {
        return {
          menus: ['prod-satuan'],
          lookupMenus: method === 'GET' ? ['prod-produk', 'prod-kendaraan', 'inv-penerimaan', 'inv-pengeluaran'] : undefined,
          action: defaultAction,
        };
      }
      if (subPath.startsWith('/items')) {
        const bodyType = String((req.body as Record<string, unknown> | undefined)?.type || '').toUpperCase();
        const ownerMenus =
          method === 'POST' || method === 'PUT'
            ? bodyType === 'VEHICLE'
              ? ['prod-kendaraan']
              : ['prod-produk', 'prod-kendaraan']
            : ['prod-produk', 'prod-kendaraan'];
        return {
          menus: ownerMenus,
          lookupMenus: method === 'GET' ? PRODUCT_READER_MENUS : undefined,
          action: defaultAction,
        };
      }
      return { menus: ['prod-produk'], action: defaultAction };
    }

    case '/api/customers':
      return {
        menus: ['crm-pelanggan'],
        lookupMenus: method === 'GET' ? CUSTOMER_READER_MENUS : undefined,
        action: defaultAction,
      };

    case '/api/crm': {
      if (subPath === '/overview') {
        return {
          menus: ['crm-pelanggan', 'crm-prospek', 'crm-supplier', 'crm-aktivitas', 'crm-followup'],
          lookupMenus: method === 'GET' ? ['purch-permintaan', 'purch-pesanan', 'purch-penerimaan', 'purch-tagihan', 'fin-utang', 'fin-pembayaran-hutang'] : undefined,
          action: 'read',
        };
      }
      if (subPath.startsWith('/prospects')) return { menus: ['crm-prospek'], action: defaultAction };
      if (subPath.startsWith('/suppliers')) {
        return {
          menus: ['crm-supplier'],
          lookupMenus: method === 'GET' ? ['purch-permintaan', 'purch-pesanan', 'purch-tagihan', 'fin-utang'] : undefined,
          action: defaultAction,
        };
      }
      if (subPath.startsWith('/activities')) return { menus: ['crm-aktivitas'], action: defaultAction };
      if (subPath.startsWith('/followups')) return { menus: ['crm-followup'], action: defaultAction };
      return { menus: ['crm-pelanggan'], action: defaultAction };
    }

    case '/api/quotations': {
      if (method === 'POST' && subPath.endsWith('/convert-to-so')) {
        return { menus: ['sales-pesanan', 'sales-penawaran'], action: 'create' };
      }
      return {
        menus: ['sales-penawaran'],
        lookupMenus: method === 'GET' ? ['sales-pesanan', 'sales-faktur'] : undefined,
        action: defaultAction,
      };
    }

    case '/api/sales-orders': {
      if (method === 'POST' && subPath === '/stock-check') {
        return { menus: ['sales-pesanan', 'sales-penawaran', 'sales-faktur'], action: 'read' };
      }
      if (method === 'POST' && subPath.startsWith('/from-quotation/')) {
        return { menus: ['sales-pesanan'], action: 'create' };
      }
      return {
        menus: ['sales-pesanan'],
        lookupMenus: method === 'GET' ? ['sales-faktur', 'sales-pengiriman', 'fin-piutang', 'fin-penerimaan-pembayaran'] : undefined,
        action: defaultAction,
      };
    }

    case '/api/invoices':
      return {
        menus: ['sales-faktur'],
        lookupMenus: method === 'GET' ? ['sales-pengiriman', 'fin-piutang', 'fin-penerimaan-pembayaran', 'ops-jadwal'] : undefined,
        action: defaultAction,
      };

    case '/api/shipments':
      return {
        menus: ['sales-pengiriman'],
        lookupMenus: method === 'GET' ? ['sales-faktur', 'sales-pesanan'] : undefined,
        action: defaultAction,
      };

    case '/api/schedules':
      return {
        menus: ['ops-jadwal', 'ops-kalender', 'ops-checkin', 'ops-penyelesaian'],
        lookupMenus: method === 'GET' ? ['sales-faktur', 'fin-pengeluaran-operasional', 'fin-penerimaan-pembayaran'] : undefined,
        action: defaultAction,
      };

    case '/api/resources':
      return {
        menus: ['ops-resource'],
        lookupMenus: method === 'GET' ? ['ops-kalender', 'ops-jadwal', 'ops-checkin', 'ops-penyelesaian'] : undefined,
        action: defaultAction,
      };

    case '/api/inventory': {
      if (subPath.startsWith('/summary') || subPath.startsWith('/stock-check')) {
        return {
          menus: ['inv-ringkasan', 'inv-valuation'],
          lookupMenus: method === 'GET' ? WAREHOUSE_READER_MENUS : undefined,
          action: 'read',
        };
      }
      if (subPath.startsWith('/receipts')) {
        return { menus: ['inv-penerimaan'], action: defaultAction };
      }
      if (subPath.startsWith('/issues')) {
        return { menus: ['inv-pengeluaran'], action: defaultAction };
      }
      if (subPath.startsWith('/transfers')) {
        return { menus: ['inv-transfer'], action: defaultAction };
      }
      if (subPath.startsWith('/adjustments')) {
        const refType = String((req.body as Record<string, unknown> | undefined)?.adjustmentType || '').toUpperCase();
        const owner = refType === 'OPNAME' ? ['inv-opname', 'inv-penyesuaian'] : ['inv-penyesuaian', 'inv-opname'];
        return { menus: owner, action: defaultAction };
      }
      return { menus: ['inv-ringkasan'], action: defaultAction };
    }

    case '/api/purchasing': {
      if (subPath === '/config') {
        return { menus: ['purch-permintaan', 'purch-pesanan', 'purch-penerimaan', 'purch-tagihan', 'purch-retur'], action: 'read' };
      }
      if (subPath.startsWith('/requisitions')) {
        if (method === 'POST' && subPath.endsWith('/convert-to-po')) {
          return { menus: ['purch-pesanan'], action: 'create' };
        }
        return { menus: ['purch-permintaan'], action: defaultAction };
      }
      if (subPath.startsWith('/orders')) {
        return {
          menus: ['purch-pesanan'],
          lookupMenus: method === 'GET' ? ['purch-penerimaan', 'purch-tagihan'] : undefined,
          action: defaultAction,
        };
      }
      if (subPath.startsWith('/receipts')) {
        return {
          menus: ['purch-penerimaan'],
          lookupMenus: method === 'GET' ? ['purch-tagihan', 'purch-retur'] : undefined,
          action: defaultAction,
        };
      }
      if (subPath.startsWith('/bills')) {
        return {
          menus: ['purch-tagihan'],
          lookupMenus: method === 'GET' ? ['fin-utang', 'fin-pembayaran-hutang', 'fin-pengeluaran-operasional', 'purch-retur'] : undefined,
          action: defaultAction,
        };
      }
      if (subPath.startsWith('/supplier-payments')) {
        return { menus: ['fin-pembayaran-hutang', 'purch-tagihan'], action: defaultAction };
      }
      return { menus: ['purch-permintaan'], action: defaultAction };
    }

    case '/api/finance': {
      if (subPath.startsWith('/accounts')) {
        const isMutationAdjust = method === 'POST' && subPath.endsWith('/adjust');
        return {
          menus: isMutationAdjust ? ['fin-kas-bank', 'fin-master-kas', 'fin-rekonsiliasi-bank'] : ['fin-master-kas', 'fin-kas-bank'],
          lookupMenus:
            method === 'GET'
              ? [
                  'fin-penerimaan-pembayaran',
                  'fin-pembayaran-hutang',
                  'fin-pengeluaran-operasional',
                  'fin-piutang',
                  'fin-utang',
                  'fin-transfer-dana',
                  'fin-report-transaksi',
                  'fin-rekonsiliasi-bank',
                  'purch-tagihan',
                  'sales-faktur',
                ]
              : undefined,
          action: defaultAction,
        };
      }
      if (subPath.startsWith('/receipts')) {
        return { menus: ['fin-penerimaan-pembayaran', 'fin-piutang'], action: defaultAction };
      }
      if (subPath.startsWith('/receivables')) {
        return {
          menus: ['fin-piutang'],
          lookupMenus: method === 'GET' ? ['fin-penerimaan-pembayaran', 'sales-faktur'] : undefined,
          action: defaultAction,
        };
      }
      if (subPath.startsWith('/expenses')) {
        return { menus: ['fin-pengeluaran-operasional'], action: defaultAction };
      }
      if (subPath.startsWith('/categories')) {
        return {
          menus: ['fin-pengeluaran-operasional', 'fin-master-kas'],
          lookupMenus: method === 'GET' ? ['fin-report-transaksi', 'fin-kas-bank'] : undefined,
          action: defaultAction,
        };
      }
      if (subPath.startsWith('/vehicles') || subPath.startsWith('/suppliers')) {
        return {
          menus: ['fin-pengeluaran-operasional', 'fin-pembayaran-hutang', 'fin-utang'],
          action: 'read',
        };
      }
      if (subPath.startsWith('/payables')) {
        const isPay = method === 'POST' && subPath.endsWith('/pay');
        return {
          menus: isPay ? ['fin-pembayaran-hutang', 'fin-utang'] : ['fin-utang', 'fin-pembayaran-hutang'],
          lookupMenus: method === 'GET' ? ['fin-pengeluaran-operasional', 'purch-tagihan'] : undefined,
          action: defaultAction,
        };
      }
      if (subPath.startsWith('/transfers')) {
        return { menus: ['fin-transfer-dana'], action: defaultAction };
      }
      if (subPath.startsWith('/report-transactions')) {
        return {
          menus: ['fin-report-transaksi', 'fin-kas-bank', 'fin-rekonsiliasi-bank'],
          action: 'read',
        };
      }
      return { menus: ['fin-kas-bank'], action: defaultAction };
    }

    case '/api/accounting': {
      if (subPath.startsWith('/accounts')) {
        return {
          menus: ['acc-daftar-akun'],
          lookupMenus:
            method === 'GET'
              ? ['acc-jurnal-umum', 'acc-buku-besar', 'acc-neraca-saldo', 'acc-aset-tetap', 'acc-penyusutan', 'acc-tutup-buku']
              : undefined,
          action: defaultAction,
        };
      }
      if (subPath.startsWith('/journals')) {
        if (method === 'GET') {
          return {
            menus: ['acc-jurnal-umum', 'acc-buku-besar', 'acc-neraca-saldo', 'acc-tutup-buku'],
            action: 'read',
          };
        }
        return { menus: ['acc-jurnal-umum'], action: defaultAction };
      }
      if (subPath.startsWith('/fixed-assets')) {
        return {
          menus: ['acc-aset-tetap'],
          lookupMenus: method === 'GET' ? ['acc-penyusutan'] : undefined,
          action: defaultAction,
        };
      }
      if (subPath.startsWith('/depreciations')) {
        if (method === 'POST' && subPath.endsWith('/post')) {
          return { menus: ['acc-penyusutan'], action: 'create' };
        }
        return { menus: ['acc-penyusutan'], action: defaultAction };
      }
      if (subPath.startsWith('/closing')) {
        if (method === 'POST' && subPath.endsWith('/execute')) {
          return { menus: ['acc-tutup-buku'], action: 'create' };
        }
        return { menus: ['acc-tutup-buku'], action: defaultAction };
      }
      return { menus: ['acc-daftar-akun'], action: defaultAction };
    }

    case '/api/reports':
      return {
        menus: [
          'rep-penjualan',
          'rep-pembelian',
          'rep-persediaan',
          'rep-booking',
          'rep-keuangan',
          'rep-pajak',
          'rep-profitabilitas',
          'rep-hr',
        ],
        action: 'read',
      };

    default:
      return null;
  }
}

function actorMatchesRule(actor: ActorContext, rule: CrudRule): boolean {
  if (actor.role === 'SUPER_ADMIN') return true;
  if (actor.role === 'OWNER') return true;

  for (const menuId of rule.menus) {
    if (hasMenuPermission(actor, menuId, rule.action)) {
      return true;
    }
    // For action endpoints like /post, /execute, /pay, /adjust, allow if user has update OR create on that menu
    if (rule.action === 'update' && rule.menus.length === 1 && menuId === 'acc-tutup-buku') {
      if (hasMenuPermission(actor, menuId, 'create')) return true;
    }
  }

  if (rule.action === 'read' && rule.lookupMenus) {
    for (const lookupId of rule.lookupMenus) {
      if (hasMenuPermission(actor, lookupId, 'read')) {
        return true;
      }
    }
  }

  // Note: for /closing/execute or /depreciations/post where primary action is 'create', also allow 'update'
  if (rule.action === 'create' && rule.menus.some((m) => m === 'acc-tutup-buku' || m === 'acc-penyusutan')) {
    for (const menuId of rule.menus) {
      if (hasMenuPermission(actor, menuId, 'update')) return true;
    }
  }

  return false;
}

export function requireMenuCrud(mountPrefix: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rule = resolveMenuCrudRule(mountPrefix, req);
      if (!rule) {
        next();
        return;
      }

      const actor = await resolveAuthenticatedActor(req);
      if (!actor) {
        res.status(401).json({ error: 'Sesi aktif diperlukan.' });
        return;
      }

      if (actorMatchesRule(actor, rule)) {
        next();
        return;
      }

      res.status(403).json({
        error: `Akses ditolak. Role Anda tidak memiliki izin ${ACTION_LABEL[rule.action]} untuk menu terkait (${rule.menus.join(', ')}).`,
        requiredMenus: rule.menus,
        requiredAction: rule.action,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal memverifikasi hak akses CRUD menu.' });
    }
  };
}
