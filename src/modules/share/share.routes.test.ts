import express from 'express';
import request from 'supertest';
import { prisma } from '../../utils/prisma.utils';
import { cacheGetJson, cacheSetJson } from '../../utils/redis.utils';
import shareRouter from './share.routes';
import {
   generateOgImageSvg,
   getCreatorShareData,
   SHARE_CACHE_PREFIX,
   SHARE_CACHE_TTL_SECONDS,
} from './share.service';

jest.mock('../../utils/prisma.utils', () => ({
   prisma: {
      creatorProfile: { findFirst: jest.fn() },
      keyOwnership: { count: jest.fn() },
      creatorPriceSnapshot: { findFirst: jest.fn() },
   },
}));

jest.mock('../../utils/redis.utils', () => ({
   cacheGetJson: jest.fn(),
   cacheSetJson: jest.fn(),
}));

jest.mock('../../config', () => ({
   envConfig: {
      PUBLIC_SITE_URL: 'https://app.example.test',
      BACKEND_URL: 'https://api.example.test',
   },
}));

const mockCreatorFindFirst = prisma.creatorProfile.findFirst as jest.Mock;
const mockKeyOwnershipCount = prisma.keyOwnership.count as jest.Mock;
const mockPriceFindFirst = prisma.creatorPriceSnapshot.findFirst as jest.Mock;
const mockCacheGetJson = cacheGetJson as jest.Mock;
const mockCacheSetJson = cacheSetJson as jest.Mock;

function buildApp() {
   const app = express();
   app.use('/share', shareRouter);
   app.use(
      (
         _err: Error,
         _req: express.Request,
         res: express.Response,
         _next: express.NextFunction
      ) => {
         res.status(500).json({ success: false, error: 'Internal error' });
      }
   );
   return app;
}

describe('share HTTP routes and data loader', () => {
   const app = buildApp();

   beforeEach(() => {
      jest.clearAllMocks();
      mockCacheGetJson.mockResolvedValue(null);
      mockCacheSetJson.mockResolvedValue(undefined);
      mockCreatorFindFirst.mockResolvedValue({
         id: 'creator-1',
         handle: 'alice',
         displayName: 'Alice <Dev>',
         bio: 'Builder on Stellar',
         avatarUrl: 'https://cdn.example.test/alice.png',
      });
      mockKeyOwnershipCount.mockResolvedValue(14);
      mockPriceFindFirst.mockResolvedValue({ currentPrice: 27.5 });
   });

   it('GET /share/creators/:handle returns OG HTML and caches it', async () => {
      const res = await request(app).get('/share/creators/alice');

      expect(res.status).toBe(200);
      expect(res.text).toContain('og:title');
      expect(res.text).toContain('Alice &lt;Dev&gt;');
      expect(res.text).toContain('https://app.example.test/creators/alice');
      expect(mockCacheSetJson).toHaveBeenCalledWith(
         `${SHARE_CACHE_PREFIX}alice`,
         expect.stringContaining('Alice &lt;Dev&gt;'),
         SHARE_CACHE_TTL_SECONDS
      );
   });

   it('GET /share/creators/:handle serves cached HTML when present', async () => {
      mockCacheGetJson.mockResolvedValueOnce('<html>cached-share</html>');

      const res = await request(app).get('/share/creators/alice');

      expect(res.status).toBe(200);
      expect(res.text).toBe('<html>cached-share</html>');
      expect(mockCacheSetJson).not.toHaveBeenCalled();
   });

   it('GET /share/creators/:handle renders not-found OG HTML for unknown handle', async () => {
      mockCreatorFindFirst.mockResolvedValueOnce(null);

      const res = await request(app).get('/share/creators/nobody');

      expect(res.status).toBe(200);
      expect(res.text).toContain('Creator not found');
      expect(mockCacheSetJson).toHaveBeenCalledWith(
         `${SHARE_CACHE_PREFIX}nobody`,
         expect.stringContaining('Creator not found'),
         SHARE_CACHE_TTL_SECONDS
      );
   });

   it('GET /share/creators/:handle/image.png renders escaped SVG card', async () => {
      const res = await request(app).get('/share/creators/alice/image.png');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('svg+xml');
      expect(res.body.toString('utf8')).toContain('Alice &lt;Dev&gt;');
      expect(res.body.toString('utf8')).toContain('14 holders');
      expect(res.body.toString('utf8')).toContain('27.5');
      const svg = res.text ?? res.body.toString('utf8');
      expect(svg).toContain('Alice &lt;Dev&gt;');
      expect(svg).toContain('14 holders');
      expect(svg).toContain('27.5');
   });

   it('GET /share/creators/:handle/image.png returns 404 for unknown handle', async () => {
      mockCreatorFindFirst.mockResolvedValueOnce(null);

      const res = await request(app).get('/share/creators/unknown/image.png');

      expect(res.status).toBe(404);
      expect(res.body.toString('utf8')).toContain('Creator not found');
      expect(res.text ?? res.body.toString('utf8')).toContain(
         'Creator not found'
      );
   });

   it('GET /share/default-image.svg returns fallback SVG with 24h Cache-Control', async () => {
      const res = await request(app).get('/share/default-image.svg');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('svg+xml');
      expect(res.headers['cache-control']).toBe('public, max-age=86400');
      expect(res.body.toString('utf8')).toContain('Access Layer');
      expect(res.text ?? res.body.toString('utf8')).toContain('Access Layer');
   });

   it('getCreatorShareData computes priceBucket and defaults missing price to 0', async () => {
      mockPriceFindFirst.mockResolvedValueOnce(null);
      const data = await getCreatorShareData('alice');

      expect(data).toMatchObject({
         handle: 'alice',
         price: '0',
         priceBucket: '0',
         holderCount: 14,
      });
      const svg = generateOgImageSvg(data!);
      expect(svg).toContain('<svg');
   });

   it('returns 500 when Prisma throws', async () => {
      mockCreatorFindFirst.mockRejectedValueOnce(new Error('db failure'));

      const res = await request(app).get('/share/creators/alice');
      expect(res.status).toBe(500);
   });
});
