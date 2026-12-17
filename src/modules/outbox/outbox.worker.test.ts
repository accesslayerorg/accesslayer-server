import { getRequestContext } from '../../utils/als.utils';
import { logger } from '../../utils/logger.utils';
import { OutboxService } from './outbox.service';
import { OutboxPublisherWorker } from './outbox.worker';

jest.mock('../../utils/logger.utils', () => ({
   logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

jest.mock('./outbox.service', () => ({
   OutboxService: {
      getUnpublished: jest.fn(),
      markPublished: jest.fn(),
      incrementAttempts: jest.fn(),
      moveToDeadLetter: jest.fn(),
   },
}));

const mockService = OutboxService as unknown as {
   getUnpublished: jest.Mock;
   markPublished: jest.Mock;
};
const mockInfo = (logger as unknown as { info: jest.Mock }).info;

describe('OutboxPublisherWorker request correlation', () => {
   beforeEach(() => {
      jest.clearAllMocks();
      mockService.markPublished.mockResolvedValue(undefined);
   });

   it('publishes each event under the context of the request that enqueued it', async () => {
      mockService.getUnpublished.mockResolvedValue([
         { id: 'e1', type: 'order_executable', requestId: 'req-abc', attempts: 0 },
         { id: 'e2', type: 'trade_indexed', requestId: null, attempts: 0 },
      ]);

      const requestIds: Record<string, string | undefined> = {};
      mockInfo.mockImplementation((_fields: unknown, message: string) => {
         if (message === 'Published order executable event') {
            requestIds.e1 = getRequestContext()?.requestId;
         }
         if (message === 'Published trade indexed event') {
            requestIds.e2 = getRequestContext()?.requestId;
         }
      });

      await OutboxPublisherWorker.processBatch();

      expect(requestIds.e1).toBe('req-abc');
      expect(requestIds.e2).toBeUndefined();
      expect(mockService.markPublished).toHaveBeenCalledTimes(2);
   });
});
