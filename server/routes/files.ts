import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import path from 'path';
import sharp from 'sharp';
import { getBusinessIdentity } from './businessIdentity';
import { resolveActorContext } from '../utils/authContext';
import {
  createSignedDownloadUrl,
  deleteFileFromStorage,
  getFileFromStorage,
  uploadFileToStorage,
  verifyR2Connection,
} from '../utils/r2Storage';

const maxMb = Number(process.env.UPLOAD_MAX_SIZE_MB) || 10;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maxMb * 1024 * 1024,
  },
});

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/tiff',
  'image/avif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const BRANDING_LOGO_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const BRANDING_LOGO_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const BRANDING_FAVICON_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);
const BRANDING_FAVICON_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.ico']);

function isIcoBuffer(buf: Buffer): boolean {
  return buf.length >= 4 && buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00;
}

export function createFilesRouter(): Router {
  const router = Router();

  router.get('/status', async (_req: Request, res: Response) => {
    const status = await verifyR2Connection();
    res.json(status);
  });

  router.post('/upload', upload.single('file'), async (req: Request, res: Response) => {
    try {
      const uploadActor = await resolveActorContext(req).catch(() => null);
      if (!uploadActor) {
        res.status(401).json({ error: 'Autentikasi diperlukan.' });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'File wajib disertakan pada request upload.' });
        return;
      }

      const lowerMime = (file.mimetype || '').toLowerCase();
      const ext = path.extname(file.originalname || '').toLowerCase();
      const category = String(req.body?.category || 'documents').trim();

      if (lowerMime && !ALLOWED_MIME_TYPES.has(lowerMime)) {
        res.status(400).json({
          error: 'Tipe file tidak didukung. Gunakan gambar (JPG/PNG/WebP/ICO), PDF, atau DOCX.',
        });
        return;
      }

      const isLogoCategory =
        category === 'branding-primary-logo' ||
        category === 'branding-document-logo' ||
        category === 'logo';
      const isFaviconCategory = category === 'branding-favicon';

      if (isLogoCategory) {
        if (!BRANDING_LOGO_MIMES.has(lowerMime) || !BRANDING_LOGO_EXTS.has(ext)) {
          res.status(400).json({
            error: 'Logo harus berformat PNG, JPG, atau WebP.',
          });
          return;
        }
        if (file.size > 5 * 1024 * 1024) {
          res.status(400).json({
            error: 'Ukuran file logo maksimal 5 MB.',
          });
          return;
        }
        try {
          const meta = await sharp(file.buffer).metadata();
          if (!meta.width || !meta.height) {
            throw new Error('Dimensi gambar tidak valid.');
          }
        } catch {
          res.status(400).json({
            error: 'File logo bukan gambar valid atau file rusak.',
          });
          return;
        }
      }

      if (isFaviconCategory) {
        if (!BRANDING_FAVICON_MIMES.has(lowerMime) || !BRANDING_FAVICON_EXTS.has(ext)) {
          res.status(400).json({
            error: 'Favicon harus berformat ICO, PNG, JPG, atau WebP.',
          });
          return;
        }
        if (file.size > 1 * 1024 * 1024) {
          res.status(400).json({
            error: 'Ukuran file favicon maksimal 1 MB.',
          });
          return;
        }
        const isIco =
          ext === '.ico' ||
          lowerMime === 'image/x-icon' ||
          lowerMime === 'image/vnd.microsoft.icon';
        if (isIco) {
          if (!isIcoBuffer(file.buffer)) {
            res.status(400).json({ error: 'File .ico tidak valid.' });
            return;
          }
        } else {
          try {
            const meta = await sharp(file.buffer).metadata();
            if (!meta.width || !meta.height) {
              throw new Error('Dimensi gambar tidak valid.');
            }
          } catch {
            res.status(400).json({ error: 'File favicon bukan gambar valid atau file rusak.' });
            return;
          }
        }
      }

      const actor = await resolveActorContext(req);
      const headerTenant = String(req.headers['x-tenant-id'] ?? '').trim();
      const headerBusiness = String(req.headers['x-business-id'] ?? '').trim();
      const targetTenant = headerTenant && headerTenant === actor.tenantId ? headerTenant : actor.tenantId;
      const targetBusiness = headerBusiness || actor.businessId;

      const business = getBusinessIdentity(targetTenant, targetBusiness);
      const rawModule = String(req.body?.module || 'Entity Information').trim();
      const moduleName = rawModule === 'legal-entities' ? 'Entity Information' : rawModule;
      const entityCode = String(req.body?.entityCode || business.businessCode || 'general');

      const uploaded = await uploadFileToStorage({
        buffer: file.buffer,
        originalName: file.originalname,
        mimeType: file.mimetype || 'application/octet-stream',
        businessCode: business.businessCode,
        module: moduleName,
        entityCode,
        category,
      });

      res.status(201).json({
        data: uploaded,
        message: `File "${uploaded.fileName}" berhasil diunggah ke ${uploaded.storageProvider}.`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal mengunggah file ke object storage.',
      });
    }
  });

  router.get('/view', async (req: Request, res: Response) => {
    try {
      const key = String(req.query.key || '').trim();
      if (!key) {
        res.status(400).json({ error: 'Parameter key wajib diisi.' });
        return;
      }

      const download = req.query.download === '1' || req.query.download === 'true';
      const result = await getFileFromStorage(key);

      res.setHeader('Content-Type', result.contentType);
      res.setHeader(
        'Content-Disposition',
        `${download ? 'attachment' : 'inline'}; filename="${encodeURIComponent(result.fileName)}"`
      );
      res.send(result.buffer);
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'File tidak ditemukan.',
      });
    }
  });

  router.get('/signed-url', async (req: Request, res: Response) => {
    try {
      const key = String(req.query.key || '').trim();
      if (!key) {
        res.status(400).json({ error: 'Parameter key wajib diisi.' });
        return;
      }
      const url = await createSignedDownloadUrl(key);
      res.json({ url });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal membuat signed URL.',
      });
    }
  });

  router.delete('/', async (req: Request, res: Response) => {
    try {
      const deleteActor = await resolveActorContext(req).catch(() => null);
      if (!deleteActor) {
        res.status(401).json({ error: 'Autentikasi diperlukan.' });
        return;
      }
      const key = String(req.query.key || req.body?.key || '').trim();
      if (!key) {
        res.status(400).json({ error: 'Parameter key wajib diisi.' });
        return;
      }
      await deleteFileFromStorage(key);
      res.json({ message: 'File berhasil dihapus dari storage.' });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal menghapus file.',
      });
    }
  });

  return router;
}
