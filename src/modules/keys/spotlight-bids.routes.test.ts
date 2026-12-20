jest.mock('../../middlewares/jwt-auth.middleware', () => ({
   requireJwtAuth: (req: any, _res: any, next: any) => {
      req.user = { wallet: 'GWALLET_TEST_123' };
      next();
   },
}));

jest.mock('./spotlight-bids.service', () => {
   const actual = jest.requireActual('./spotlight-bids.service');
   return {
      ...actual,
      placeSpotlightBid: jest.fn(),
      getSpotlightBidsForCurrentEpoch: jest.fn(),
      getMySpotlightBidForCurrentEpoch: jest.fn(),
   };
});

import express from 'express';
import request from 'supertest';
import keysRouter from './keys.routes';
import {
   placeSpotlightBid,
   getSpotlightBidsForCurrentEpoch,
   getMySpotlightBidForCurrentEpoch,
   BidTooLowError,
} from './spotlight-bids.service';

const mockPlace = placeSpotlightBid as jest.Mock;
const mockList = getSpotlightBidsForCurrentEpoch as jest.Mock;
const mockMine = getMySpotlightBidForCurrentEpoch as jest.Mock;

const app = express();
app.use(express.json());
app.use('/api/v1/keys', keysRouter);
app.use((err: any, _req: any, res: any, _next: any) => {
   res.status(500).json({ error: err.message });
});

describe('Key spotlight bids routes', () => {
   beforeEach(() => jest.clearAllMocks());

   it('POST /:keyId/spotlight/bids stores a valid bid', async () => {
      mockPlace.mockResolvedValue({
         bid: { id: 'b1', key_id: 'k1', wallet: 'GWALLET_TEST_123', amount: '12.0000000', epoch_id: 'e1', created_at: '2026-01-01T00:00:00.000Z' },
         previousHighestBidder: null,
      });

      const res = await request(app)
         .post('/api/v1/keys/k1/spotlight/bids')
         .send({ amount: '12' });

      expect(res.status).toBe(201);
      expect(res.body.data.amount).toBe('12.0000000');
      expect(mockPlace).toHaveBeenCalledWith({ keyId: 'k1', wallet: 'GWALLET_TEST_123', amount: '12' });
   });

   it('POST /:keyId/spotlight/bids returns BID_TOO_LOW when too low', async () => {
      mockPlace.mockRejectedValue(new BidTooLowError('10.0000000'));

      const res = await request(app)
         .post('/api/v1/keys/k1/spotlight/bids')
         .send({ amount: '9' });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BID_TOO_LOW');
   });

   it('GET /:keyId/spotlight/bids returns epoch bids', async () => {
      mockList.mockResolvedValue({
         key_id: 'k1',
         epoch_id: 'e1',
         items: [{ id: 'b1', key_id: 'k1', wallet: 'G1', amount: '10.0000000', epoch_id: 'e1', created_at: '2026-01-01T00:00:00.000Z' }],
      });

      const res = await request(app).get('/api/v1/keys/k1/spotlight/bids');

      expect(res.status).toBe(200);
      expect(res.body.data.epoch_id).toBe('e1');
      expect(res.body.data.items).toHaveLength(1);
   });

   it('GET /:keyId/spotlight/bids/me returns wallet bid', async () => {
      mockMine.mockResolvedValue({
         key_id: 'k1',
         epoch_id: 'e1',
         bid: { id: 'b1', key_id: 'k1', wallet: 'GWALLET_TEST_123', amount: '10.0000000', epoch_id: 'e1', created_at: '2026-01-01T00:00:00.000Z' },
      });

      const res = await request(app).get('/api/v1/keys/k1/spotlight/bids/me');

      expect(res.status).toBe(200);
      expect(res.body.data.bid.wallet).toBe('GWALLET_TEST_123');
      expect(mockMine).toHaveBeenCalledWith('k1', 'GWALLET_TEST_123');
   });
});
