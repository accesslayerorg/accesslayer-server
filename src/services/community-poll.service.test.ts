import { CommunityPollService } from './community-poll.service';

describe('CommunityPollService (#1570)', () => {
   it('enforces creator-only creation, holder-only voting, vote replacement, and expiry', () => {
      const balances: Record<string, number> = {
         G_HOLDER1: 3,
         G_HOLDER2: 1,
         G_ZERO: 0,
      };
      const svc = new CommunityPollService(
         keyId => (keyId === 'k1' ? 'G_CREATOR' : undefined),
         (_keyId, wallet) => balances[wallet] ?? 0
      );

      expect(() =>
         svc.createPoll('k1', 'G_OTHER', 'Q?', ['A', 'B'], 5000)
      ).toThrow(/creator/i);
      const poll = svc.createPoll(
         'k1',
         'G_CREATOR',
         'Next topic?',
         ['DeFi', 'ZK'],
         5000
      );
      expect(poll.creatorWallet).toBe('G_CREATOR');

      expect(() => svc.castVote(poll.id, 'G_ZERO', 0, 1000)).toThrow(
         /balance/i
      );

      svc.castVote(poll.id, 'G_HOLDER1', 0, 1000);
      svc.castVote(poll.id, 'G_HOLDER2', 1, 1000);
      // Duplicate vote replaces previous choice without inflating total_votes
      const tally = svc.castVote(poll.id, 'G_HOLDER1', 1, 1500);
      expect(tally.total_votes).toBe(2);
      expect(tally.options[0].vote_count).toBe(0);
      expect(tally.options[1].vote_count).toBe(2);
      expect(tally.options[1].vote_pct).toBe(100);

      expect(() => svc.castVote(poll.id, 'G_HOLDER1', 0, 6000)).toThrow(
         /closed/i
      );
      expect(svc.getTally(poll.id, 6000).is_closed).toBe(true);
   });
});
