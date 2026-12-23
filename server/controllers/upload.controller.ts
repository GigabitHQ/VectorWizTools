import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { isAllowedQuoteUpload } from "../security";

const quoteUploadDir = path.join(process.cwd(), "uploads", "quote-requests");

if (!fs.existsSync(quoteUploadDir)) {
  fs.mkdirSync(quoteUploadDir, { recursive: true });
}

const storage_multer = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, quoteUploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${crypto.randomUUID()}`;
    cb(null, `${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

export const upload_quote = multer({
  storage: storage_multer,
  limits: { fileSize: 20 * 1024 * 1024, files: 10 }, // 20MB per file, max 10 files
  // Only design/image/archive formats. Blocks .html/.js etc., which would otherwise be served
  // from /uploads on the app origin (stored XSS).
  fileFilter: (_req, file, cb) => {
    if (isAllowedQuoteUpload(file.originalname)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${path.extname(file.originalname) || "unknown"}. Allowed: images, PDF, AI, EPS, SVG, PSD, CDR, DXF, ZIP.`));
    }
  },
});
