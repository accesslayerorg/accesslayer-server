import { applyVoteWeight, type VoteTally } from './vote-tally.utils';

const empty: VoteTally = { totalVotingWeight: '0', results: {} };

describe('applyVoteWeight', () => {
   it('creates a new option bucket from zero', () => {
      const result = applyVoteWeight(empty, '5', 'yes');
      expect(result).toEqual({ totalVotingWeight: '5', results: { yes: '5' } });
   });

   it('accumulates into an existing option and keeps the others', () => {
      const current: VoteTally = {
         totalVotingWeight: '12',
         results: { yes: '7', no: '5' },
      };
      const result = applyVoteWeight(current, '3', 'yes');
      expect(result.totalVotingWeight).toBe('15');
      expect(result.results).toEqual({ yes: '10', no: '5' });
   });

   it('leaves totals unchanged for a zero weight', () => {
      const current: VoteTally = {
         totalVotingWeight: '12',
         results: { yes: '12' },
      };
      const result = applyVoteWeight(current, '0', 'yes');
      expect(result).toEqual(current);
      // A zero vote for a new option still creates its bucket at zero.
      expect(applyVoteWeight(current, '0', 'no').results).toEqual({
         yes: '12',
         no: '0',
      });
   });

   it('does not mutate its input', () => {
      const current: VoteTally = {
         totalVotingWeight: '1',
         results: { yes: '1' },
      };
      applyVoteWeight(current, '4', 'yes');
      expect(current).toEqual({
         totalVotingWeight: '1',
         results: { yes: '1' },
      });
   });

   it('folds several votes sequentially into total and per-option buckets', () => {
      let tally = empty;
      tally = applyVoteWeight(tally, '10', 'yes');
      tally = applyVoteWeight(tally, '4', 'no');
      tally = applyVoteWeight(tally, '6', 'yes');
      tally = applyVoteWeight(tally, '1', 'abstain');
      expect(tally).toEqual({
         totalVotingWeight: '21',
         results: { yes: '16', no: '4', abstain: '1' },
      });
   });

   it('keeps exact precision for values beyond Number.MAX_SAFE_INTEGER', () => {
      const big = '9007199254740993'; // 2^53 + 1
      const once = applyVoteWeight(empty, big, 'yes');
      expect(once.totalVotingWeight).toBe(big);
      const twice = applyVoteWeight(once, big, 'yes');
      expect(twice.totalVotingWeight).toBe('18014398509481986');
      expect(twice.results.yes).toBe('18014398509481986');

      const huge = '123456789012345678901234567890';
      expect(applyVoteWeight(empty, huge, 'a').results.a).toBe(huge);
   });

   it('treats a missing results map as empty', () => {
      const result = applyVoteWeight(
         { totalVotingWeight: '1' } as unknown as VoteTally,
         '2',
         'yes'
      );
      expect(result).toEqual({ totalVotingWeight: '3', results: { yes: '2' } });
   });

   it('throws for a non-numeric weight instead of silently ignoring it', () => {
      expect(() => applyVoteWeight(empty, 'abc', 'yes')).toThrow();
      expect(() => applyVoteWeight(empty, '1.5', 'yes')).toThrow();
   });

   it('treats an unset stored total as zero', () => {
      const result = applyVoteWeight(
         { totalVotingWeight: '', results: {} },
         '9',
         'yes'
      );
      expect(result.totalVotingWeight).toBe('9');
   });
});
