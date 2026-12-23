export interface Poll {
   id: string;
   keyId: string;
   creatorWallet: string;
   question: string;
   options: string[];
   expiresAt: number;
   votes: Map<string, number>;
}

export interface PollTallyOption {
   option: string;
   vote_count: number;
   vote_pct: number;
}

export interface PollTally {
   pollId: string;
   question: string;
   options: PollTallyOption[];
   total_votes: number;
   is_closed: boolean;
}

export class CommunityPollService {
   private readonly polls = new Map<string, Poll>();
   private seq = 0;

   constructor(
      private readonly getKeyCreator: (keyId: string) => string | undefined,
      private readonly getHolderBalance: (
         keyId: string,
         wallet: string
      ) => number
   ) {}

   createPoll(
      keyId: string,
      callerWallet: string,
      question: string,
      options: string[],
      expiresAt: number
   ): Poll {
      const creator = this.getKeyCreator(keyId);
      if (!creator || creator !== callerWallet) {
         throw new Error('Only the key creator can create a poll');
      }
      if (options.length < 2) {
         throw new Error('Poll requires at least two options');
      }
      const id = `poll_${++this.seq}`;
      const poll: Poll = {
         id,
         keyId,
         creatorWallet: callerWallet,
         question,
         options: [...options],
         expiresAt,
         votes: new Map(),
      };
      this.polls.set(id, poll);
      return poll;
   }

   castVote(
      pollId: string,
      callerWallet: string,
      optionIndex: number,
      now: number = Date.now()
   ): PollTally {
      const poll = this.polls.get(pollId);
      if (!poll) throw new Error('Poll not found');
      if (now >= poll.expiresAt) throw new Error('Poll is closed');
      if (optionIndex < 0 || optionIndex >= poll.options.length) {
         throw new Error('Invalid option_index');
      }
      if (this.getHolderBalance(poll.keyId, callerWallet) <= 0) {
         throw new Error('Caller must hold non-zero key balance to vote');
      }
      poll.votes.set(callerWallet, optionIndex);
      return this.getTally(pollId, now);
   }

   getTally(pollId: string, now: number = Date.now()): PollTally {
      const poll = this.polls.get(pollId);
      if (!poll) throw new Error('Poll not found');

      const counts = new Array<number>(poll.options.length).fill(0);
      for (const idx of poll.votes.values()) {
         counts[idx] += 1;
      }
      const total_votes = poll.votes.size;
      return {
         pollId: poll.id,
         question: poll.question,
         options: poll.options.map((option, i) => ({
            option,
            vote_count: counts[i],
            vote_pct:
               total_votes === 0
                  ? 0
                  : Math.round((counts[i] / total_votes) * 10_000) / 100,
         })),
         total_votes,
         is_closed: now >= poll.expiresAt,
      };
   }
}
