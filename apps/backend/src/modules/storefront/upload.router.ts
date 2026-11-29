import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { NextFunction, Request, RequestHandler, Response, Router } from 'express';
import multer from 'multer';
import { requireAdminToken } from '../../core/admin-token.middleware';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const DEFAULT_MAX_UPLOAD_BYTES = MAX_UPLOAD_BYTES;
export const FILE_TOO_LARGE_CODE = 'FILE_TOO_LARGE';

const DEFAULT_IMAGES_DIRECTORY = path.resolve(__dirname, '..', '..', '..', 'public', 'images');

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'image/avif': '.avif'
};

export interface UploadRouterOptions {
  imagesDirectory?: string;
  maxFileSizeBytes?: number;
}

interface HttpError extends Error {
  statusCode?: number;
  code?: string;
}

function badRequest(message: string): HttpError {
  const error = new Error(message) as HttpError;
  error.statusCode = 400;
  error.code = 'INVALID_FILE_TYPE';
  return error;
}

function isAllowedImage(mimeType: string): boolean {
  return Object.prototype.hasOwnProperty.call(IMAGE_EXTENSIONS, mimeType.toLowerCase());
}

function formatMegabytes(bytes: number): string {
  const megabytes = bytes / (1024 * 1024);
  return Number.isInteger(megabytes) ? `${megabytes} MB` : `${megabytes.toFixed(1)} MB`;
}

function fileTooLargeBody(maxFileSizeBytes: number): {
  error: string;
  code: string;
  message: string;
  messageAr: string;
  maxSizeBytes: number;
} {
  const size = formatMegabytes(maxFileSizeBytes);
  return {
    error: FILE_TOO_LARGE_CODE,
    code: FILE_TOO_LARGE_CODE,
    message: `Image exceeds the maximum size of ${size}`,
    messageAr: `حجم الصورة يتجاوز الحد الأقصى المسموح به وهو ${size}`,
    maxSizeBytes: maxFileSizeBytes
  };
}

function sendFileTooLarge(res: Response, maxFileSizeBytes: number): void {
  res.status(413).json(fileTooLargeBody(maxFileSizeBytes));
}

function removeFileQuietly(filePath: string | undefined): void {
  if (!filePath) {
    return;
  }
  try {
    fs.rmSync(filePath, { force: true });
  } catch {
    /* the file may already have been removed by multer */
  }
}

function createUploadMiddleware(config: {
  imagesDirectory: string;
  maxFileSizeBytes: number;
}): RequestHandler {
  const storage = multer.diskStorage({
    destination: (_req, _file, callback) => {
      fs.mkdir(config.imagesDirectory, { recursive: true }, error => {
        callback(error, config.imagesDirectory);
      });
    },
    filename: (_req, file, callback) => {
      const extension = IMAGE_EXTENSIONS[file.mimetype.toLowerCase()] ?? '.bin';
      callback(null, `upload-${Date.now()}-${crypto.randomUUID()}${extension}`);
    }
  });

  const upload = multer({
    storage,
    limits: { fileSize: config.maxFileSizeBytes + 1 },
    fileFilter: (_req, file, callback) => {
      if (!isAllowedImage(file.mimetype)) {
        callback(badRequest('Only image files (jpeg, png, gif, webp, avif) are allowed'));
        return;
      }
      callback(null, true);
    }
  });

  return (req: Request, res: Response, next: NextFunction): void => {
    upload.single('image')(req, res, (error: unknown) => {
      if (error) {
        if (error instanceof multer.MulterError) {
          if (error.code === 'LIMIT_FILE_SIZE') {
            sendFileTooLarge(res, config.maxFileSizeBytes);
            return;
          }
          res.status(400).json({ error: error.code, message: error.message });
          return;
        }

        const statusCode = (error as HttpError).statusCode;
        if (typeof statusCode === 'number') {
          res.status(statusCode).json({
            error: (error as HttpError).code ?? 'INVALID_UPLOAD',
            message: (error as Error).message
          });
          return;
        }

        res.status(500).json({ error: 'UPLOAD_FAILED', message: 'Upload failed' });
        return;
      }

      const uploadedFile = req.file;
      if (uploadedFile && uploadedFile.size > config.maxFileSizeBytes) {
        removeFileQuietly(uploadedFile.path);
        sendFileTooLarge(res, config.maxFileSizeBytes);
        return;
      }

      next();
    });
  };
}

export function createUploadRouter(options: UploadRouterOptions = {}): Router {
  const router = Router();
  const imagesDirectory = options.imagesDirectory ?? DEFAULT_IMAGES_DIRECTORY;
  const maxFileSizeBytes = options.maxFileSizeBytes ?? DEFAULT_MAX_UPLOAD_BYTES;
  const upload = createUploadMiddleware({ imagesDirectory, maxFileSizeBytes });

  router.post('/admin/uploads', requireAdminToken, upload, (req: Request, res: Response) => {
    if (!req.file) {
      res.status(400).json({
        error: 'NO_FILE',
        message: 'No image file was sent in the "image" field'
      });
      return;
    }

    res.status(201).json({ url: `/images/${req.file.filename}` });
  });

  return router;
}

export default createUploadRouter;
