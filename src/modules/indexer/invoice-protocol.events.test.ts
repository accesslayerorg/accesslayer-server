import { parseInvoiceProtocolEvent } from './invoice-protocol.events';

describe('parseInvoiceProtocolEvent', () => {
   it('parses TradeRecorded payloads and uses the ledger timestamp', () => {
      const event = parseInvoiceProtocolEvent({
         eventType: 'TRADE_RECORDED',
         contractId: 'market-contract',
         txHash: 'tx-hash',
         ledger: 42,
         transactionIndex: 3,
         eventIndex: 7,
         timestamp: '2026-01-01T00:00:00Z',
         payload: {
            invoice_id: '123',
            price: '1000000',
            amount: '25',
         },
      });

      expect(event).toMatchObject({
         eventType: 'TradeRecorded',
         entityKey: 'secondary:123',
         payload: {
            invoice_id: '123',
            price: '1000000',
            amount: '25',
         },
         timestamp: new Date('2026-01-01T00:00:00Z'),
      });
   });
});
