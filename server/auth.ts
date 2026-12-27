import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { store, type UserRecord } from './store.ts';

const JWT_SECRET =
  process.env.SECRET_KEY?.trim() ||
  crypto.randomBytes(32).toString('hex');

const TOKEN_EXPIRE_MINUTES = Number(process.env.ACCESS_TOKEN_EXPIRE_MINUTES || 1440);

export const ADMIN_EMAIL = (process.env.ADMIN_EMAIL?.trim() || 'aayusisg65@gmail.com').toLowerCase();

export function isAdminEnvPasscodeSet(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE?.trim());
}

export function isAdminClaimed(): boolean {
  return (
    isAdminEnvPasscodeSet() ||
    Boolean(store.adminConfig.claimed_admin_password_hash) ||
    store.users.some((u) => u.role === 'admin' && u.is_active)
  );
}

export interface AuthedRequest extends Request {
  user?: UserRecord;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signAccessToken(userId: number): string {
  return jwt.sign({ sub: String(userId) }, JWT_SECRET, {
    expiresIn: `${TOKEN_EXPIRE_MINUTES}m`,
  });
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ detail: 'Not authenticated.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { sub?: string };
    const userId = Number(decoded.sub);
    const user = store.users.find((u) => u.id === userId && u.is_active);
    if (!user) {
      res.status(401).json({ detail: 'Invalid or expired token.' });
      return;
    }
    req.user = user;
    next();
  } catch {
    res.status(401).json({ detail: 'Invalid or expired token.' });
  }
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = req.user;
  if (!user || !user.is_active) {
    res.status(401).json({ detail: 'Not authenticated.' });
    return;
  }
  if (user.role !== 'admin') {
    res.status(403).json({ detail: 'Admin access required.' });
    return;
  }
  next();
}

