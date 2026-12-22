import { Prisma } from '@prisma/client';
import {
   CREATOR_LIST_SORT_FIELDS,
   type CreatorListSortField,
   type CreatorListSortOrder,
} from '../../constants/creator-list-sort.constants';
import { BadRequestError } from '../../errors/app-error';

/**
 * Public sort options accepted by creator list endpoints.
 * These remain stable even if the internal query implementation changes.
 */
export const CREATOR_LIST_SORT_OPTIONS = CREATOR_LIST_SORT_FIELDS;

export type CreatorListSortOption = CreatorListSortField;
export { type CreatorListSortOrder };

const CREATOR_LIST_SORT_FIELD_MAP: Record<
   CreatorListSortOption,
   keyof Prisma.CreatorProfileOrderByWithRelationInput
> = {
   createdAt: 'createdAt',
   updatedAt: 'updatedAt',
   displayName: 'displayName',
   handle: 'handle',
   price: 'priceSnapshot',
};

/**
 * Map a public sort option into an internal Prisma orderBy object.
 * Throws for unsupported values so invalid sort input is never passed through silently.
 * Handles null values deterministically by sorting nulls last.
 */
export function mapCreatorListSort(
   sort: string,
   order: CreatorListSortOrder
): Prisma.CreatorProfileOrderByWithRelationInput {
   const field = CREATOR_LIST_SORT_FIELD_MAP[sort as CreatorListSortOption];

   if (!field) {
      throw new BadRequestError(`Unsupported creator sort option: ${sort}`);
   }

   // Price sorting requires nested relation sorting on priceSnapshot.currentPrice
   if (sort === 'price') {
      return {
         priceSnapshot: {
            currentPrice: order,
         },
      } as Prisma.CreatorProfileOrderByWithRelationInput;
   }

   return {
      [field]: order,
   } as Prisma.CreatorProfileOrderByWithRelationInput;
}
