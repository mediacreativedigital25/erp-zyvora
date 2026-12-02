import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { loadAppEnv } from './envLoader';

loadAppEnv();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOCAL_UPLOAD_DIR = path.resolve(__dirname, '../uploads');

export interface UploadedFileMeta {
  fileName: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
  storageProvider: 'R2' | 'LOCAL';
  objectKey: string;
  bucket: string;
  viewUrl: string;
}

export function getR2Config() {
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucketName = (process.env.R2_BUCKET_NAME || 'zyvoramedia').trim();
  const endpoint =
    (process.env.R2_ENDPOINT || '').trim() ||
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '');
  const publicUrl = (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    endpoint,
    publicUrl,
  };
}

export function isR2Configured(): boolean {
  const cfg = getR2Config();
  return Boolean(cfg.accountId && cfg.accessKeyId && cfg.secretAccessKey && cfg.bucketName && cfg.endpoint);
}

let cachedClient: S3Client | null = null;
let cachedSignature = '';

function getR2Client(): S3Client {
  const cfg = getR2Config();
  const sig = `${cfg.endpoint}|${cfg.accessKeyId}|${cfg.secretAccessKey}`;
  if (cachedClient && cachedSignature === sig) {
    return cachedClient;
  }
  cachedClient = new S3Client({
    region: 'auto',
    endpoint: cfg.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
  cachedSignature = sig;
  return cachedClient;
}

function sanitizeSegment(input: string, fallback: string, allowSpace = false): string {
  const pattern = allowSpace ? /[^a-zA-Z0-9 ._-]+/g : /[^a-zA-Z0-9._-]+/g;
  const cleaned = input
    .trim()
    .replace(/\.\./g, '')
    .replace(pattern, '-')
    .replace(/-+/g, '-')
    .replace(/^[- ]+|[- ]+$/g, '');
  return cleaned || fallback;
}

const CONVERTIBLE_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/tiff',
  'image/avif',
]);

const CONVERTIBLE_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.tiff', '.avif']);

async function convertImageToWebpIfNeeded(params: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  category?: string;
}): Promise<{ buffer: Buffer; fileName: string; mimeType: string }> {
  const lowerMime = (params.mimeType || '').toLowerCase();
  const ext = path.extname(params.originalName || '').toLowerCase();

  // Preserve .ico favicon files natively without sharp re-encoding
  if (
    ext === '.ico' ||
    lowerMime === 'image/x-icon' ||
    lowerMime === 'image/vnd.microsoft.icon'
  ) {
    return {
      buffer: params.buffer,
      fileName: params.originalName,
      mimeType: 'image/x-icon',
    };
  }

  const isImage = CONVERTIBLE_IMAGE_MIMES.has(lowerMime) || CONVERTIBLE_IMAGE_EXTS.has(ext);

  if (!isImage) {
    return {
      buffer: params.buffer,
      fileName: params.originalName,
      mimeType: params.mimeType || 'application/octet-stream',
    };
  }

  const baseName = path.basename(params.originalName, ext) || 'image';
  const webpFileName = `${baseName}.webp`;
  const isFavicon = params.category === 'branding-favicon';
  const isBrandingLogo =
    params.category === 'branding-primary-logo' ||
    params.category === 'branding-document-logo' ||
    params.category === 'logo';

  let pipeline = sharp(params.buffer).rotate();
  if (isFavicon) {
    pipeline = pipeline.resize({
      width: 256,
      height: 256,
      fit: 'inside',
      withoutEnlargement: true,
    });
  } else if (isBrandingLogo) {
    pipeline = pipeline.resize({
      width: 2048,
      height: 2048,
      fit: 'inside',
      withoutEnlargement: true,
    });
  }

  const webpBuffer = await pipeline
    .webp({
      quality: isFavicon ? 95 : isBrandingLogo ? 92 : 82,
      alphaQuality: isFavicon || isBrandingLogo ? 100 : 85,
      effort: 4,
    })
    .toBuffer();

  return {
    buffer: webpBuffer,
    fileName: webpFileName,
    mimeType: 'image/webp',
  };
}

export function buildObjectKey(params: {
  businessCode: string;
  module: string;
  entityCode?: string;
  category?: string;
  originalName: string;
}): string {
  const mod = sanitizeSegment(params.module || 'Entity Information', 'Entity Information', true);
  const biz = sanitizeSegment(params.businessCode || '001', '001');
  const entity = sanitizeSegment(params.entityCode || 'shared', 'shared');
  const cat = sanitizeSegment(params.category || 'files', 'files');
  const file = sanitizeSegment(params.originalName || 'document.bin', 'document.bin');
  const shortId = crypto.randomUUID().slice(0, 8);

  return `${mod}/${biz}/${entity}/${cat}/${shortId}-${file}`;
}

export function assertSafeObjectKey(key: string): string {
  const normalized = key.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || normalized.includes('..')) {
    throw new Error('Object key tidak valid.');
  }
  return normalized;
}

export async function uploadFileToStorage(params: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  businessCode: string;
  module: string;
  entityCode?: string;
  category?: string;
}): Promise<UploadedFileMeta> {
  const processed = await convertImageToWebpIfNeeded({
    buffer: params.buffer,
    originalName: params.originalName,
    mimeType: params.mimeType,
    category: params.category,
  });

  const objectKey = buildObjectKey({
    businessCode: params.businessCode,
    module: params.module,
    entityCode: params.entityCode,
    category: params.category,
    originalName: processed.fileName,
  });
  const uploadedAt = new Date().toISOString();
  const viewUrl = `/api/files/view?key=${encodeURIComponent(objectKey)}`;

  if (isR2Configured()) {
    const cfg = getR2Config();
    const client = getR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucketName,
        Key: objectKey,
        Body: processed.buffer,
        ContentType: processed.mimeType,
        Metadata: {
          originalname: encodeURIComponent(processed.fileName),
          businesscode: params.businessCode,
        },
      })
    );

    return {
      fileName: processed.fileName,
      fileSize: processed.buffer.length,
      mimeType: processed.mimeType,
      uploadedAt,
      storageProvider: 'R2',
      objectKey,
      bucket: cfg.bucketName,
      viewUrl,
    };
  }

  // Fallback to local storage when R2 credentials are empty
  const targetPath = path.join(LOCAL_UPLOAD_DIR, objectKey);
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, processed.buffer);

  return {
    fileName: processed.fileName,
    fileSize: processed.buffer.length,
    mimeType: processed.mimeType,
    uploadedAt,
    storageProvider: 'LOCAL',
    objectKey,
    bucket: 'local-uploads',
    viewUrl,
  };
}

export async function getFileFromStorage(rawKey: string): Promise<{
  buffer: Buffer;
  contentType: string;
  fileName: string;
}> {
  const key = assertSafeObjectKey(rawKey);
  const fileName = path.basename(key).replace(/^[a-f0-9]{8}-/, '') || path.basename(key);

  if (isR2Configured()) {
    const cfg = getR2Config();
    const client = getR2Client();
    try {
      const response = await client.send(
        new GetObjectCommand({
          Bucket: cfg.bucketName,
          Key: key,
        })
      );
      const byteArray = await response.Body?.transformToByteArray();
      if (byteArray) {
        return {
          buffer: Buffer.from(byteArray),
          contentType: response.ContentType || 'application/octet-stream',
          fileName,
        };
      }
    } catch {
      // Fallback check local disk in case older file was uploaded locally
    }
  }

  const localPath = path.resolve(LOCAL_UPLOAD_DIR, key);
  if (!localPath.startsWith(LOCAL_UPLOAD_DIR + path.sep) || !fs.existsSync(localPath)) {
    throw new Error('File tidak ditemukan di penyimpanan.');
  }

  return {
    buffer: fs.readFileSync(localPath),
    contentType: guessMimeType(fileName),
    fileName,
  };
}

export async function createSignedDownloadUrl(rawKey: string, expiresInSeconds = 300): Promise<string> {
  const key = assertSafeObjectKey(rawKey);
  if (!isR2Configured()) {
    return `/api/files/view?key=${encodeURIComponent(key)}`;
  }
  const cfg = getR2Config();
  const client = getR2Client();
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: cfg.bucketName,
      Key: key,
    }),
    { expiresIn: expiresInSeconds }
  );
}

export async function deleteFileFromStorage(rawKey: string): Promise<void> {
  const key = assertSafeObjectKey(rawKey);
  if (isR2Configured()) {
    const cfg = getR2Config();
    const client = getR2Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: cfg.bucketName,
        Key: key,
      })
    );
  }
  const localPath = path.join(LOCAL_UPLOAD_DIR, key);
  if (fs.existsSync(localPath)) {
    fs.unlinkSync(localPath);
  }
}

export async function verifyR2Connection(): Promise<{
  connected: boolean;
  provider: 'R2' | 'LOCAL';
  bucket: string;
  error?: string;
}> {
  const cfg = getR2Config();
  if (!isR2Configured()) {
    return {
      connected: false,
      provider: 'LOCAL',
      bucket: 'local-uploads',
      error: 'Variabel R2 belum lengkap.',
    };
  }

  try {
    const client = getR2Client();
    await client.send(new HeadBucketCommand({ Bucket: cfg.bucketName }));
    return {
      connected: true,
      provider: 'R2',
      bucket: cfg.bucketName,
    };
  } catch (err) {
    return {
      connected: false,
      provider: 'R2',
      bucket: cfg.bucketName,
      error: err instanceof Error ? err.message : 'Gagal terhubung ke bucket R2.',
    };
  }
}

function guessMimeType(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.ico') return 'image/x-icon';
  return 'application/octet-stream';
}
