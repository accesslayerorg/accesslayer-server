import { prisma } from '../../utils/prisma.utils';
import { envConfig } from '../../config';

export const SHARE_CACHE_PREFIX = 'share:v1:';
export const SHARE_CACHE_TTL_SECONDS = 600; // 10 minutes

export function escapeHtml(text: string): string {
   return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
}

/** Public site base URL from configuration, without a trailing slash. */
export function getPublicSiteUrl(): string {
   return envConfig.PUBLIC_SITE_URL.replace(/\/+$/, '');
}

/** Absolute URL of the fallback image served by this API (see share.routes.ts). */
export function getDefaultShareImageUrl(): string {
   return `${envConfig.BACKEND_URL.replace(/\/+$/, '')}/share/default-image.svg`;
}

/** Canonical page URL of a creator; the handle is URL-encoded. */
export function getCreatorPageUrl(handle: string): string {
   return `${getPublicSiteUrl()}/creators/${encodeURIComponent(handle)}`;
}

/**
 * Absolute image URL: an absolute avatar is kept, a site-relative one is
 * resolved against the public site URL, and a missing one falls back to the
 * default image.
 */
export function resolveShareImageUrl(avatarUrl: string | null): string {
   const trimmed = avatarUrl?.trim();
   if (!trimmed) return getDefaultShareImageUrl();
   if (/^https?:\/\//i.test(trimmed)) return trimmed;
   return `${getPublicSiteUrl()}/${trimmed.replace(/^\/+/, '')}`;
}

/** Static SVG served as the fallback share image. */
export function generateDefaultImageSvg(): string {
   return `<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
   <rect width="1200" height="630" fill="#1a1a2e"/>
   <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-size="64" fill="#ffd93d">Access Layer</text>
</svg>`;
}

/** Share page for a handle that does not exist. */
export function generateNotFoundHtml(handle: string): string {
   const pageUrl = escapeHtml(getCreatorPageUrl(handle));
   const siteUrl = escapeHtml(getPublicSiteUrl());
   const image = escapeHtml(getDefaultShareImageUrl());
   return `<!DOCTYPE html>
<html lang="en">
<head>
   <meta charset="UTF-8">
   <link rel="canonical" href="${pageUrl}">
   <meta property="og:title" content="Creator not found">
   <meta property="og:description" content="The requested creator could not be found">
   <meta property="og:type" content="website">
   <meta property="og:image" content="${image}">
   <meta property="og:url" content="${pageUrl}">
   <meta property="og:site_name" content="Access Layer">
   <meta name="twitter:card" content="summary">
   <meta name="twitter:title" content="Creator not found">
   <meta name="twitter:description" content="The requested creator could not be found">
   <meta http-equiv="refresh" content="0; url=${siteUrl}">
</head>
<body>
   <p>Creator not found</p>
</body>
</html>`;
}

interface CreatorShareData {
   handle: string;
   displayName: string | null;
   bio: string | null;
   avatarUrl: string | null;
   price: string;
   holderCount: number;
   priceBucket: string;
}

function getPriceBucket(price: string): string {
   const p = Number(price);
   if (isNaN(p)) return '0';
   return `${Math.floor(p / 10) * 10}`;
}

export async function getCreatorShareData(
   handle: string
): Promise<CreatorShareData | null> {
   const resolved = await prisma.creatorProfile.findFirst({
      where: {
         OR: [
            { handle },
            { id: handle },
         ],
      },
      select: {
         id: true,
         handle: true,
         displayName: true,
         bio: true,
         avatarUrl: true,
      },
   });

   if (!resolved) return null;

   const holderCount = await prisma.keyOwnership.count({
      where: { creatorId: resolved.id, balance: { gt: 0 } },
   });

   const priceSnapshot = await prisma.creatorPriceSnapshot.findFirst({
      where: { creatorId: resolved.id },
      orderBy: { updatedAt: 'desc' },
      select: { currentPrice: true },
   });

   const price = priceSnapshot?.currentPrice?.toString() || '0';

   return {
      handle: resolved.handle,
      displayName: resolved.displayName,
      bio: resolved.bio,
      avatarUrl: resolved.avatarUrl,
      price,
      holderCount,
      priceBucket: getPriceBucket(price),
   };
}

export function generateOgHtml(data: CreatorShareData): string {
   const escapedDisplayName = escapeHtml(data.displayName ?? data.handle);
   const escapedBio = escapeHtml(data.bio ?? '');
   const imageUrl = escapeHtml(resolveShareImageUrl(data.avatarUrl));
   const pageUrl = escapeHtml(getCreatorPageUrl(data.handle));

   return `<!DOCTYPE html>
<html lang="en">
<head>
   <meta charset="UTF-8">
   <meta property="og:title" content="${escapedDisplayName}">
   <meta property="og:description" content="${escapedBio}">
   <meta property="og:type" content="website">
   <meta property="og:image" content="${imageUrl}">
   <link rel="canonical" href="${pageUrl}">
   <meta property="og:url" content="${pageUrl}">
   <meta property="og:site_name" content="Access Layer">
   <meta name="twitter:card" content="summary_large_image">
   <meta name="twitter:title" content="${escapedDisplayName}">
   <meta name="twitter:description" content="${escapedBio}">
   <meta name="twitter:image" content="${imageUrl}">
   <meta http-equiv="refresh" content="0; url=${pageUrl}">
</head>
<body>
   <p>Creator: ${escapedDisplayName}</p>
   <p>Price: ${data.price}</p>
   <p>Holders: ${data.holderCount}</p>
</body>
</html>`;
}

export function generateOgImageSvg(data: CreatorShareData): string {
   const escapedDisplayName = escapeHtml(data.displayName ?? data.handle);
   const price = data.price;
   const holderCount = data.holderCount;

   return `<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
   <defs>
      <linearGradient id="grad" x1="0%" y1="0%" x2="0%" y2="100%">
         <stop offset="0%" stop-color="#1a1a2e"/>
         <stop offset="100%" stop-color="#151525"/>
      </linearGradient>
   </defs>
   <rect width="1200" height="630" fill="url(#grad)"/>
   <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-size="60" fill="#ff6b6b">${escapedDisplayName}</text>
   <text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" font-size="40" fill="#ffd93d">${price}</text>
   <text x="50%" y="60%" dominant-baseline="middle" text-anchor="middle" font-size="36" fill="#4ecdc4">${holderCount} holders</text>
</svg>`;
}

export async function getCreatorShareImageSvg(
   handle: string
): Promise<CreatorShareData | null> {
   return await getCreatorShareData(handle);
}