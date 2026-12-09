import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const revokedTokens = new Set<string>();

interface TokenPayload {
  sub: string;
  role: 'admin';
  jti: string;
  iat: number;
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function verifyPlaintextSecret(candidate: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function signAdminToken(username: string): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenPayload = {
    sub: username,
    role: 'admin',
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + 60 * 60 * 12,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifyAdminToken(token: string | undefined | null): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as TokenPayload;
    if (parsed.role !== 'admin') return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (revokedTokens.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function revokeAdminToken(token: string | undefined | null) {
  const payload = verifyAdminToken(token);
  if (payload?.jti) {
    revokedTokens.add(payload.jti);
  }
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  if (!authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  const payload = verifyAdminToken(token);
  if (!payload) {
    res.status(401).json({ error: 'جلسة الإدارة غير صالحة أو منتهية. يرجى تسجيل الدخول.' });
    return;
  }
  (req as Request & { adminUser?: string }).adminUser = payload.sub;
  next();
}

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return { allowed: true };
  }
  if (entry.count >= 10) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  entry.count += 1;
  return { allowed: true };
}

export function resetLoginRateLimit(ip: string) {
  loginAttempts.delete(ip);
}

export function validateAndDecodeProofImage(
  dataUrlOrBase64: string,
  maxBytes = 720 * 1024
): { filename: string; contentType: string; buffer: Buffer } {
  if (typeof dataUrlOrBase64 !== 'string' || dataUrlOrBase64.length < 32) {
    throw new Error('صورة إثبات التحويل غير صالحة.');
  }

  let base64Body = dataUrlOrBase64.trim();
  const dataUrlMatch = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(base64Body);
  if (dataUrlMatch) {
    base64Body = dataUrlMatch[2];
  } else if (base64Body.startsWith('data:')) {
    throw new Error('صيغة الصورة غير مدعومة. يرجى رفع صورة PNG أو JPG أو WEBP.');
  }

  if (base64Body.length > Math.ceil((maxBytes * 4) / 3) + 32) {
    throw new Error('حجم صورة إثبات التحويل يتجاوز الحد المسموح.');
  }

  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length < 16 || buffer.length > maxBytes) {
    throw new Error('حجم الصورة غير صالح.');
  }

  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;

  const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  let ext: 'png' | 'jpg' | 'webp' | null = null;
  let contentType = '';

  if (isPng) {
    ext = 'png';
    contentType = 'image/png';
  } else if (isJpg) {
    ext = 'jpg';
    contentType = 'image/jpeg';
  } else if (isWebp) {
    ext = 'webp';
    contentType = 'image/webp';
  }

  if (!ext) {
    throw new Error('الملف المرفوع ليس صورة حقيقية بصيغة PNG أو JPG أو WEBP.');
  }

  return {
    filename: `proof-${crypto.randomUUID()}.${ext}`,
    contentType,
    buffer,
  };
}

export function isValidProofFilename(filename: string): boolean {
  return /^proof-[a-f0-9-]{36}\.(png|jpg|webp)$/.test(filename);
}
