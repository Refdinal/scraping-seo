import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { getSql } from './db.js';

const ACCESS_COOKIE = 'monitor_access';
const REFRESH_COOKIE = 'monitor_refresh';
const ACCESS_SECONDS = 15 * 60;
const REFRESH_SECONDS = 7 * 24 * 60 * 60;

function secretKey() {
  const secret = import.meta.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error('JWT_SECRET harus diisi dengan minimal 32 karakter.');
  return new TextEncoder().encode(secret);
}

function tokenHash(value) {
  return createHash('sha256').update(value).digest('hex');
}

function cookieOptions(maxAge, httpOnly = true) {
  return {
    httpOnly,
    secure: import.meta.env.PROD,
    sameSite: 'strict',
    path: '/',
    maxAge,
  };
}

async function createAccessToken(admin) {
  return new SignJWT({ email: admin.email, type: 'access' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(admin.id))
    .setIssuedAt()
    .setExpirationTime('15m')
    .sign(secretKey());
}

async function issueRefreshToken(adminId) {
  const rawToken = randomBytes(48).toString('base64url');
  const sql = getSql();
  await sql`
    INSERT INTO refresh_tokens (admin_id, token_hash, expires_at)
    VALUES (${adminId}, ${tokenHash(rawToken)}, now() + interval '7 days')
  `;
  return rawToken;
}

export async function setAuthCookies(cookies, admin) {
  const accessToken = await createAccessToken(admin);
  const refreshToken = await issueRefreshToken(admin.id);
  cookies.set(ACCESS_COOKIE, accessToken, cookieOptions(ACCESS_SECONDS));
  cookies.set(REFRESH_COOKIE, refreshToken, cookieOptions(REFRESH_SECONDS));
}

export function clearAuthCookies(cookies) {
  cookies.set(ACCESS_COOKIE, '', { ...cookieOptions(0), maxAge: 0 });
  cookies.set(REFRESH_COOKIE, '', { ...cookieOptions(0), maxAge: 0 });
}

export async function getAdminFromCookies(cookies) {
  const token = cookies.get(ACCESS_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ['HS256'] });
    if (payload.type !== 'access' || !payload.sub) return null;
    const sql = getSql();
    const [admin] = await sql`SELECT id, email FROM admins WHERE id = ${payload.sub} LIMIT 1`;
    return admin ?? null;
  } catch {
    return null;
  }
}

export async function refreshSession(cookies) {
  const token = cookies.get(REFRESH_COOKIE)?.value;
  if (!token) return null;
  const sql = getSql();
  const [row] = await sql`
    SELECT a.id, a.email, rt.id AS refresh_id
    FROM refresh_tokens rt
    JOIN admins a ON a.id = rt.admin_id
    WHERE rt.token_hash = ${tokenHash(token)} AND rt.expires_at > now()
    LIMIT 1
  `;
  if (!row) return null;

  await sql`DELETE FROM refresh_tokens WHERE id = ${row.refresh_id}`;
  const admin = { id: row.id, email: row.email };
  const accessToken = await createAccessToken(admin);
  const refreshToken = await issueRefreshToken(admin.id);
  cookies.set(ACCESS_COOKIE, accessToken, cookieOptions(ACCESS_SECONDS));
  cookies.set(REFRESH_COOKIE, refreshToken, cookieOptions(REFRESH_SECONDS));
  return admin;
}

export function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export async function requireAdmin(context) {
  let admin = await getAdminFromCookies(context.cookies);
  if (!admin) admin = await refreshSession(context.cookies);
  if (!admin) return { admin: null, response: jsonResponse({ error: 'Unauthorized' }, 401) };
  return { admin, response: null };
}

export async function verifyCronRequest(request) {
  const secret = import.meta.env.CRON_SECRET;
  const authorization = request.headers.get('authorization');
  if (!secret || !authorization) return false;
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authorization);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
