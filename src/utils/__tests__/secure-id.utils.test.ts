import { randomBytes } from 'crypto';
import { generateSecureId, SECURE_ID_RANDOM_BYTES } from '../secure-id.utils';

jest.mock('crypto', () => {
   const actual = jest.requireActual('crypto');
   return { ...actual, randomBytes: jest.fn(actual.randomBytes) };
});

describe('generateSecureId', () => {
   afterEach(() => {
      jest.restoreAllMocks();
   });

   it('keeps the prefix and the <prefix>-<millis>-<suffix> shape', () => {
      const id = generateSecureId('msig', () => 1700000000000);
      expect(id).toMatch(/^msig-1700000000000-[0-9a-f]{16}$/);
   });

   it.each(['msig', 'tl', 'tl-fee', 'tl-lockup', 'optimistic', 'prop-ckey123'])(
      'preserves the existing "%s" prefix',
      prefix => {
         const id = generateSecureId(prefix);
         expect(id.startsWith(`${prefix}-`)).toBe(true);
         expect(id).toMatch(new RegExp(`^${prefix}-\\d+-[0-9a-f]{16}$`));
      }
   );

   it('stays compatible with the previous ID pattern used by clients and tests', () => {
      expect(generateSecureId('msig')).toMatch(/^msig-\d+-[a-z0-9]+$/);
   });

   it('produces unique IDs within the same millisecond', () => {
      const fixedNow = () => 1700000000000;
      const ids = new Set<string>();
      for (let i = 0; i < 10_000; i++) {
         ids.add(generateSecureId('prop-key', fixedNow));
      }
      expect(ids.size).toBe(10_000);
   });

   it('draws its suffix from crypto.randomBytes, not Math.random', () => {
      const mathRandom = jest.spyOn(Math, 'random');
      (randomBytes as unknown as jest.Mock).mockClear();

      generateSecureId('msig');

      expect(mathRandom).not.toHaveBeenCalled();
      expect(randomBytes).toHaveBeenCalledWith(SECURE_ID_RANDOM_BYTES);
   });

   it.each(['', '-msig', 'msig id', 'msig/../x', 'tl:fee'])(
      'rejects invalid prefix %p',
      prefix => {
         expect(() => generateSecureId(prefix)).toThrow('Invalid ID prefix');
      }
   );
});
