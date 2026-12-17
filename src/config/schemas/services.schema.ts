import { z } from 'zod';
import { optionalNonEmptyString } from './helpers';

/**
 * Third-party services: email, file storage, payments, push notifications,
 * and IPFS gateway.
 */
export const servicesSchema = z.object({
   // Email (Gmail SMTP)
   GMAIL_USER: z.string(),
   GMAIL_APP_PASSWORD: z.string(),

   // Cloudinary
   CLOUDINARY_CLOUD_NAME: z
      .string()
      .min(1, 'CLOUDINARY_CLOUD_NAME is required for image uploads'),
   CLOUDINARY_API_KEY: z
      .string()
      .min(1, 'CLOUDINARY_API_KEY is required for image uploads'),
   CLOUDINARY_API_SECRET: z
      .string()
      .min(1, 'CLOUDINARY_API_SECRET is required for image uploads'),

   // Paystack
   PAYSTACK_SECRET_KEY: z
      .string()
      .min(1, 'PAYSTACK_SECRET_KEY is required for payment processing'),
   PAYSTACK_PUBLIC_KEY: optionalNonEmptyString,

   // Web push notifications (VAPID)
   VAPID_PUBLIC_KEY: optionalNonEmptyString,
   VAPID_PRIVATE_KEY: optionalNonEmptyString,
   VAPID_SUBJECT: optionalNonEmptyString,

   // Social metadata sync (Pinata gateway used to resolve avatar CIDs)
   PINATA_GATEWAY_URL: z
      .string()
      .url(
         'PINATA_GATEWAY_URL must be a valid URL (e.g. https://gateway.pinata.cloud/ipfs)'
      )
      .default('https://gateway.pinata.cloud/ipfs'),
});
