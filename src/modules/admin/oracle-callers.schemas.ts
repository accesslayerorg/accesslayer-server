// src/modules/admin/oracle-callers.schemas.ts
import { z } from 'zod';

/**
 * Matches Stellar Ed25519 public key StrKey structure (SEP-23: 'G' + 55 base32 chars).
 * Note: regex checks syntax only; prefer StrKey.isValidEd25519PublicKey when
 * enforcing CRC16-XMODEM checksum validation on live on-chain submissions.
 */
export const STELLAR_ADDRESS_REGEX = /^G[A-Z2-7]{55}$/;

export function isValidStellarAddress(address: unknown): address is string {
   return typeof address === 'string' && STELLAR_ADDRESS_REGEX.test(address);
}

export const addOracleCallerSchema = z.object({
   address: z
      .string({ required_error: 'Invalid contract address' })
      .refine(isValidStellarAddress, 'Invalid contract address'),
});
