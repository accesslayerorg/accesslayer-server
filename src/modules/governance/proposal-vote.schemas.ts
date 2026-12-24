import { StrKey } from '@stellar/stellar-base';
import { z } from 'zod';

export const PROPOSAL_VOTE_CHOICES = ['for', 'against', 'abstain'] as const;

export type ProposalVoteChoice = (typeof PROPOSAL_VOTE_CHOICES)[number];

/** Canonical base64 for exactly 64 bytes (an Ed25519 signature). */
const ED25519_SIGNATURE_BASE64 = /^[A-Za-z0-9+/]{86}==$/;

/** POST /proposals/:id/vote */
export const SubmitProposalVoteSchema = z
   .object({
      wallet: z
         .string({ required_error: 'wallet is required' })
         .refine(StrKey.isValidEd25519PublicKey, 'Invalid Stellar wallet'),
      vote: z.enum(PROPOSAL_VOTE_CHOICES),
      signed_message: z
         .string({ required_error: 'signed_message is required' })
         .regex(
            ED25519_SIGNATURE_BASE64,
            'signed_message must be a base64-encoded 64-byte Ed25519 signature'
         ),
   })
   .strict();

export type SubmitProposalVoteInput = z.infer<typeof SubmitProposalVoteSchema>;
