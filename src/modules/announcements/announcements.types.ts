// src/modules/announcements/announcements.types.ts

import { z } from 'zod';

export const AnnouncementStatus = {
   draft: 'draft',
   scheduled: 'scheduled',
   published: 'published',
   cancelled: 'cancelled',
} as const;

export type AnnouncementStatus =
   (typeof AnnouncementStatus)[keyof typeof AnnouncementStatus];

export const AnnouncementStatusSchema = z.nativeEnum(AnnouncementStatus);

export const CreateAnnouncementSchema = z
   .object({
      content: z.string(),
      scheduledAt: z.union([z.string(), z.date()]).nullish(),
      status: z.string().optional(),
   })
   .passthrough();

export type CreateAnnouncementInput = z.infer<
   typeof CreateAnnouncementSchema
>;

export const UpdateAnnouncementSchema = z
   .object({
      content: z.string().optional(),
      scheduledAt: z
         .union([z.string(), z.date()])
         .nullish()
         .transform(value => value ?? undefined),
      status: z.string().optional(),
      action: z.string().optional(),
      cancel: z.boolean().optional(),
   })
   .passthrough();

export type UpdateAnnouncementInput = z.infer<
   typeof UpdateAnnouncementSchema
>;

export interface SerializedAnnouncement {
   id: string;
   keyId: string;
   key_id: string;
   content: string;
   status: string;
   scheduledAt: string | null;
   scheduled_at: string | null;
   publishedAt: string | null;
   published_at: string | null;
   createdAt: string;
   created_at: string;
   updatedAt: string;
   updated_at: string;
}

export interface AnnouncementPublishedEvent {
   id: string;
   keyId: string;
   content: string;
   status: 'published';
   publishedAt: Date;
}
