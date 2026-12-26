import { z } from 'zod';
import { optionalNonEmptyString } from './helpers';

/**
 * Third-party service credentials: email, image storage, payments, and IPFS.
 */
export const servicesSchema = z.object({
   // Email (Gmail)
   GMAIL_USER: z.string(),
   GMAIL_APP_PASSWORD: z.string(),

   // Cloudinary image storage
   CLOUDINARY_CLOUD_NAME: z
      .string()
      .min(1, 'CLOUDINARY_CLOUD_NAME is required for image uploads'),
   CLOUDINARY_API_KEY: z
      .string()
      .min(1, 'CLOUDINARY_API_KEY is required for image uploads'),
   CLOUDINARY_API_SECRET: z
      .string()
      .min(1, 'CLOUDINARY_API_SECRET is required for image uploads'),

   // Paystack payments
   PAYSTACK_SECRET_KEY: z
      .string()
      .min(1, 'PAYSTACK_SECRET_KEY is required for payment processing'),
   PAYSTACK_PUBLIC_KEY: optionalNonEmptyString,

   // Pinata IPFS gateway — used to resolve avatar CIDs for social metadata sync.
   PINATA_GATEWAY_URL: z
      .string()
      .url(
         'PINATA_GATEWAY_URL must be a valid URL (e.g. https://gateway.pinata.cloud/ipfs)'
      )
      .default('https://gateway.pinata.cloud/ipfs'),

   // Circuit breaker admin webhook (#1532). When set, trigger events are POSTed
   // to this endpoint with velocity and threshold data.
   CIRCUIT_BREAKER_ALERT_WEBHOOK_URL: optionalNonEmptyString,
});
