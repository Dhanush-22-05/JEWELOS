import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { BadRequestError, NotFoundError } from '../common/errors/app-error'

export const MAX_RESUME_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB

export const RESUME_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'resumes')

export function ensureResumeUploadDirectory(): string {
  if (!fs.existsSync(RESUME_UPLOAD_DIR)) {
    fs.mkdirSync(RESUME_UPLOAD_DIR, { recursive: true })
  }
  return RESUME_UPLOAD_DIR
}

export interface ResumeValidationResult {
  valid: boolean
  extension: string
  mimeType: string
  error?: string
}

/**
 * Validates file extension, MIME type, and actual buffer contents (magic bytes).
 * Supports PDF (.pdf), Microsoft Word (.doc, .docx).
 */
export function validateResumeContent(
  buffer: Buffer,
  originalFilename: string,
  declaredMimeType: string
): ResumeValidationResult {
  const ext = path.extname(originalFilename || '').toLowerCase()

  if (!['.pdf', '.doc', '.docx'].includes(ext)) {
    return {
      valid: false,
      extension: ext,
      mimeType: declaredMimeType,
      error: 'Unsupported file format. Only PDF (.pdf) and Microsoft Word (.doc, .docx) files are accepted.',
    }
  }

  if (buffer.length === 0) {
    return {
      valid: false,
      extension: ext,
      mimeType: declaredMimeType,
      error: 'Uploaded file is empty (0 bytes).',
    }
  }

  if (buffer.length > MAX_RESUME_SIZE_BYTES) {
    return {
      valid: false,
      extension: ext,
      mimeType: declaredMimeType,
      error: `File size exceeds the 5 MB limit (received ${(buffer.length / (1024 * 1024)).toFixed(2)} MB).`,
    }
  }

  // 1. PDF Verification: starts with %PDF- (0x25, 0x50, 0x44, 0x46)
  if (ext === '.pdf') {
    if (
      buffer.length >= 4 &&
      buffer[0] === 0x25 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x44 &&
      buffer[3] === 0x46
    ) {
      return { valid: true, extension: '.pdf', mimeType: 'application/pdf' }
    }
    return {
      valid: false,
      extension: ext,
      mimeType: declaredMimeType,
      error: 'File content does not match a valid PDF document header.',
    }
  }

  // 2. Legacy Word .doc (OLE Compound File): D0 CF 11 E0 A1 B1 1A E1
  if (ext === '.doc') {
    if (
      buffer.length >= 8 &&
      buffer[0] === 0xd0 &&
      buffer[1] === 0xcf &&
      buffer[2] === 0x11 &&
      buffer[3] === 0xe0 &&
      buffer[4] === 0xa1 &&
      buffer[5] === 0xb1 &&
      buffer[6] === 0x1a &&
      buffer[7] === 0xe1
    ) {
      return { valid: true, extension: '.doc', mimeType: 'application/msword' }
    }
    return {
      valid: false,
      extension: ext,
      mimeType: declaredMimeType,
      error: 'File content does not match a valid Microsoft Word (.doc) compound document header.',
    }
  }

  // 3. Modern Word .docx (ZIP archive format): PK\x03\x04 (0x50, 0x4B, 0x03, 0x04)
  if (ext === '.docx') {
    if (
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04
    ) {
      return {
        valid: true,
        extension: '.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }
    }
    return {
      valid: false,
      extension: ext,
      mimeType: declaredMimeType,
      error: 'File content does not match a valid Microsoft Word (.docx) archive header.',
    }
  }

  return {
    valid: false,
    extension: ext,
    mimeType: declaredMimeType,
    error: 'Unrecognized file format or corrupted binary data.',
  }
}

/**
 * Resolves safe absolute path within uploads/resumes and prevents directory traversal.
 */
export function getSafeResumePath(storedFilePath: string): string {
  ensureResumeUploadDirectory()
  const fullPath = path.isAbsolute(storedFilePath)
    ? path.resolve(storedFilePath)
    : path.resolve(process.cwd(), storedFilePath)

  const normalizedUploadDir = `${RESUME_UPLOAD_DIR}${path.sep}`
  if (!fullPath.startsWith(normalizedUploadDir) && fullPath !== RESUME_UPLOAD_DIR) {
    throw new BadRequestError('Security alert: Path traversal attempt detected.')
  }

  if (!fs.existsSync(fullPath)) {
    throw new NotFoundError('Resume file not found on disk.')
  }

  return fullPath
}

/**
 * Safely removes a stored resume file from disk.
 */
export function deleteStoredResumeFile(storedFilePath?: string | null): boolean {
  if (!storedFilePath) return false
  try {
    ensureResumeUploadDirectory()
    const fullPath = path.isAbsolute(storedFilePath)
      ? path.resolve(storedFilePath)
      : path.resolve(process.cwd(), storedFilePath)

    const normalizedUploadDir = `${RESUME_UPLOAD_DIR}${path.sep}`
    if (fullPath.startsWith(normalizedUploadDir) && fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath)
      return true
    }
  } catch {
    // Ignore unlink failures
  }
  return false
}

/**
 * Saves validated buffer to disk with an unpredictable UUID filename.
 */
export function saveResumeBuffer(
  buffer: Buffer,
  originalFilename: string
): { relativePath: string; absolutePath: string; originalName: string; size: number } {
  const dir = ensureResumeUploadDirectory()
  const ext = path.extname(originalFilename).toLowerCase()
  const safeUniqueName = `${randomUUID()}${ext}`
  const absolutePath = path.join(dir, safeUniqueName)
  const relativePath = path.relative(process.cwd(), absolutePath)

  fs.writeFileSync(absolutePath, buffer)
  return {
    relativePath,
    absolutePath,
    originalName: path.basename(originalFilename),
    size: buffer.length,
  }
}

