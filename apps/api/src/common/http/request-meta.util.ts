import type { Request } from 'express';

export interface HttpClientMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

export function extractHttpClientMeta(req: Request): HttpClientMeta {
  const forwardedFor = req.header('x-forwarded-for');
  const ipAddress =
    forwardedFor?.split(',')[0]?.trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    null;
  const userAgent = req.header('user-agent')?.slice(0, 255) ?? null;
  return { ipAddress, userAgent };
}
