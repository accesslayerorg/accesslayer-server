import { AsyncController } from '../../types/auth.types';
import { cacheGetJson, cacheSetJson } from '../../utils/redis.utils';
import {
   getCreatorShareData,
   generateNotFoundHtml,
   generateOgHtml,
   generateDefaultImageSvg,
   generateOgImageSvg,
   SHARE_CACHE_PREFIX,
   SHARE_CACHE_TTL_SECONDS,
} from './share.service';

export const httpGetCreatorShare: AsyncController = async (
   req,
   res,
   next
) => {
   try {
      let handle = req.params.handle;
      if (Array.isArray(handle)) {
         handle = handle[0];
      }
      const stringHandle: string = handle;
      const cacheKey = `${SHARE_CACHE_PREFIX}${stringHandle}`;
      const data = await getCreatorShareData(stringHandle);

      let cached = await cacheGetJson<string>(cacheKey);
      if (cached) {
         return res.send(cached);
      }

      if (!data) {
         const fallbackHtml = generateNotFoundHtml(stringHandle);
         await cacheSetJson(cacheKey, fallbackHtml, SHARE_CACHE_TTL_SECONDS);
         return res.send(fallbackHtml);
      }

      const html = generateOgHtml(data);
      await cacheSetJson(cacheKey, html, SHARE_CACHE_TTL_SECONDS);
      return res.send(html);
   } catch (error) {
      next(error);
   }
};

export const httpGetCreatorShareImage: AsyncController = async (
   req,
   res,
   next
) => {
   try {
      let handle = req.params.handle;
      if (Array.isArray(handle)) {
         handle = handle[0];
      }
      const stringHandle: string = handle;
      const data = await getCreatorShareData(stringHandle);

      if (!data) {
         return res.status(404).type('image/svg+xml').send(`
<?xml version="1.0" encoding="UTF-8"?>
<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
   <rect width="1200" height="630" fill="#1a1a2e"/>
   <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-size="40" fill="#888" >Creator not found</text>
</svg>
      `);
      }

      const svg = generateOgImageSvg(data);
      return res.type('image/svg+xml').send(svg);
   } catch (error) {
      next(error);
   }
};

/** GET /share/default-image.svg: the fallback image used when a creator has no avatar. */
export const httpGetDefaultShareImage: AsyncController = async (
   _req,
   res,
   next
) => {
   try {
      res.set('Cache-Control', 'public, max-age=86400');
      return res.type('image/svg+xml').send(generateDefaultImageSvg());
   } catch (error) {
      next(error);
   }
};
