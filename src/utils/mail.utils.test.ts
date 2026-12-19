import { EmailTemplates, formatEmailTimestamp } from './mail.utils';

jest.mock('../config', () => ({
   envConfig: { FRONTEND_URL: 'https://example.com' },
}));
jest.mock('./logger.utils', () => ({ logger: {} }));

describe('email timestamps', () => {
   const instant = '2026-03-08T07:00:00Z';

   it('defaults to UTC for missing or invalid preferences', () => {
      const expected = 'Mar 8, 2026, 07:00:00 Coordinated Universal Time';
      expect(formatEmailTimestamp(instant)).toBe(expected);
      expect(formatEmailTimestamp(instant, 'Invalid/Zone')).toBe(expected);
      expect(formatEmailTimestamp('2026-03-08T07:00:00')).toBe(expected);
   });

   it.each([
      [
         '2026-03-08T06:59:59Z',
         'America/New_York',
         '01:59:59 Eastern Standard Time',
      ],
      [instant, 'America/New_York', '03:00:00 Eastern Daylight Time'],
      [instant, 'Asia/Kolkata', '12:30:00 India Standard Time'],
   ])('formats %s in %s', (timestamp, zone, expected) => {
      expect(formatEmailTimestamp(timestamp, zone)).toContain(expected);
   });

   it('renders the recipient zone on the submitted line', () => {
      expect(
         EmailTemplates.adminActivityNotification(
            { id: 'activity', createdAt: instant },
            'Asia/Kolkata'
         )
      ).toContain(
         '<strong>Submitted:</strong> Mar 8, 2026, 12:30:00 India Standard Time'
      );
   });
});
