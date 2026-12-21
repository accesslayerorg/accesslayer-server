import { z } from 'zod';

export const CreateUserWithPasswordSchema = z.object({
   firstName: z.string(),
   lastName: z.string(),
   email: z.string().email(),

   password: z
      .string()
      .min(8, 'At least 8 characters')
      .regex(/[a-z]/, 'At least one lowercase')
      .regex(/[A-Z]/, 'At least one uppercase')
      .regex(/[0-9]/, 'At least one number'),
   phoneNumber: z.string().optional(),
});

export type CreateUserWithPasswordType = z.infer<
   typeof CreateUserWithPasswordSchema
>;

/**
 * Body for `POST /auth/login`.
 *
 * Email is trimmed and lower-cased so `User@Example.com` and
 * `user@example.com` resolve to the same account. The password is only
 * required to be present: length rules belong to registration, not login,
 * so a legacy password is never rejected with a validation error that
 * reveals anything about stored accounts.
 */
export const LoginWithPasswordSchema = z.object({
   email: z
      .string()
      .trim()
      .toLowerCase()
      .email('A valid email is required'),
   password: z.string().min(1, 'Password is required'),
});

export type LoginWithPasswordType = z.infer<typeof LoginWithPasswordSchema>;
