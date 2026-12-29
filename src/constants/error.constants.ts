// src/constants/error.constants.ts
/**
 * Shared API error codes.
 */
export const ErrorCode = {
   VALIDATION_ERROR: 'VALIDATION_ERROR',
   UNPROCESSABLE_ENTITY: 'UNPROCESSABLE_ENTITY',
   NOT_FOUND: 'NOT_FOUND',
   UNAUTHORIZED: 'UNAUTHORIZED',
   FORBIDDEN: 'FORBIDDEN',
   CONFLICT: 'CONFLICT',
   GONE: 'GONE',
   BAD_REQUEST: 'BAD_REQUEST',
   INTERNAL_ERROR: 'INTERNAL_ERROR',
   SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
   RATE_LIMIT: 'RATE_LIMIT',
   SLIPPAGE_EXCEEDED: 'slippage_exceeded',
   PRISMA_ERROR: 'DATABASE_ERROR',
   JWT_ERROR: 'TOKEN_ERROR',
   INSUFFICIENT_BALANCE: 'insufficient_balance',
   NOT_A_CREATOR: 'not_a_creator',
   TOKEN_EXPIRY_TAMPERED: 'token_expiry_tampered',
   MISSING_IAT: 'missing_iat',
   MEMO_TOO_LONG: 'memo_too_long',
   MEMO_EMPTY: 'memo_empty',
   MEMO_INVALID_ENCODING: 'memo_invalid_encoding',
   TWAP_INVALID: 'TWAPInvalid',
   TRANSFER_BLOCKED: 'TransferBlocked',
   DEPENDENCY_UNAVAILABLE: 'dependency_unavailable',
   MISSING_IDEMPOTENCY_KEY: 'missing_idempotency_key',
   REQUEST_IN_PROGRESS: 'request_in_progress',
   NOT_IMPLEMENTED: 'NOT_IMPLEMENTED',
   BID_TOO_LOW: 'BID_TOO_LOW',
   SPOTLIGHT_EPOCH_NOT_ACTIVE: 'SPOTLIGHT_EPOCH_NOT_ACTIVE',
   ALREADY_VOTED: 'AlreadyVoted',
   VOTING_CLOSED: 'VotingClosed',
   LEGS_EMPTY: 'legs_empty',
   TOO_MANY_LEGS: 'too_many_legs',
   DUPLICATE_CREATOR: 'duplicate_creator',
   DEADLINE_PASSED: 'deadline_passed',
   INSUFFICIENT_FUNDS: 'insufficient_funds',
} as const;

export type ErrorCodeType = (typeof ErrorCode)[keyof typeof ErrorCode];
