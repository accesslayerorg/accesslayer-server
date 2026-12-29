import { prisma } from '../../utils/prisma.utils';
import { CreateUserWithPasswordType } from './auth.schemas';

export const checkUserEmailExists = async (email: string) => {
   const existingEmail = await prisma.user.findFirst({
      where: {
         email,
      },
   });

   return !!existingEmail;
};

export const createNewUserWithPassword = async (
   input: CreateUserWithPasswordType & { passwordHash: string }
) => {
   const { password, ...inputWithPassword } = input;
   const newUser = await prisma.user.create({
      data: inputWithPassword,
   });

   return newUser;
};

/** The subset of `User` a password sign-in needs to authenticate and respond. */
export interface PasswordLoginUser {
   id: string;
   email: string;
   firstName: string;
   lastName: string;
   passwordHash: string;
   emailVerified: boolean;
   stellarWallet: { address: string } | null;
}

/**
 * Loads the account for a password sign-in, including the linked Stellar
 * wallet (if any) so the issued token can carry the wallet claim the JWT
 * guards expect.
 *
 * Returns `null` for an unknown email. Callers must not distinguish between
 * "no such account" and "wrong password" in the response.
 */
export const findUserByEmailForPasswordLogin = async (
   email: string
): Promise<PasswordLoginUser | null> => {
   return prisma.user.findUnique({
      where: { email },
      select: {
         id: true,
         email: true,
         firstName: true,
         lastName: true,
         passwordHash: true,
         emailVerified: true,
         stellarWallet: { select: { address: true } },
      },
   });
};
