import { MAX_MENTIONS_PER_POST, parseMentions } from './mentions';

describe('parseMentions', () => {
   it('extracts a single handle', () => {
      expect(parseMentions('hello @alice')).toEqual(['alice']);
   });

   it('extracts several handles in order of first appearance', () => {
      expect(parseMentions('@bob_1 thanks, and @alice too')).toEqual(['bob_1', 'alice']);
   });

   it('lower-cases handles', () => {
      expect(parseMentions('hi @Alice')).toEqual(['alice']);
   });

   it('returns each handle once', () => {
      expect(parseMentions('@alice @ALICE @alice')).toEqual(['alice']);
   });

   it('accepts digits and underscores', () => {
      expect(parseMentions('@a_1 @_ab @9z9')).toEqual(['a_1', '_ab', '9z9']);
   });

   it('ignores handles shorter than 3 characters', () => {
      expect(parseMentions('@ab and @a')).toEqual([]);
   });

   it('accepts a 30 character handle and rejects a 31 character one', () => {
      const thirty = 'a'.repeat(30);
      expect(parseMentions(`@${thirty}`)).toEqual([thirty]);
      expect(parseMentions(`@${'a'.repeat(31)}`)).toEqual([]);
   });

   it('does not treat an email address as a mention', () => {
      expect(parseMentions('mail me at name@example.com')).toEqual([]);
   });

   it('ignores a doubled @', () => {
      expect(parseMentions('@@alice')).toEqual([]);
   });

   it('stops a handle at punctuation', () => {
      expect(parseMentions('(@alice), @bob. @carol! @dave?')).toEqual([
         'alice',
         'bob',
         'carol',
         'dave',
      ]);
   });

   it('finds a handle at the start and at the end of the text', () => {
      expect(parseMentions('@alice hi @bob')).toEqual(['alice', 'bob']);
   });

   it('ignores mentions inside inline code', () => {
      expect(parseMentions('run `@alice` for @bob')).toEqual(['bob']);
   });

   it('ignores mentions inside a fenced block', () => {
      expect(parseMentions('before\n```\n@alice\n@bob\n```\nafter @carol')).toEqual(['carol']);
   });

   it('closes a code span only with a run of the same length', () => {
      expect(parseMentions('``a ` @alice`` @bob')).toEqual(['bob']);
   });

   it('keeps reading after an unterminated backtick', () => {
      expect(parseMentions('a ` @alice and @bob')).toEqual(['alice', 'bob']);
   });

   it('returns nothing for empty or mention-free text', () => {
      expect(parseMentions('')).toEqual([]);
      expect(parseMentions('no mentions here')).toEqual([]);
   });

   it('exposes the per-post limit', () => {
      expect(MAX_MENTIONS_PER_POST).toBe(10);
   });
});
