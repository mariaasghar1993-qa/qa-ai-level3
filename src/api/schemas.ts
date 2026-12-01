import { z } from 'zod';

// The site returns HTTP 200 for every documented case; the business status lives in the body `responseCode`.
export const messageSchema = z.object({
  responseCode: z.number(),
  message: z.string(),
});
export type MessageBody = z.infer<typeof messageSchema>;

export const productSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  price: z.string().regex(/^Rs\. \d+$/, 'price must look like "Rs. 500"'),
  brand: z.string().min(1),
  category: z.object({
    usertype: z.object({ usertype: z.enum(['Women', 'Men', 'Kids']) }),
    category: z.string().min(1),
  }),
});
export type Product = z.infer<typeof productSchema>;

export const productsBodySchema = z.object({
  responseCode: z.literal(200),
  products: z.array(productSchema),
});
export type ProductsBody = z.infer<typeof productsBodySchema>;

export const brandSchema = z.object({
  id: z.number().int().positive(),
  brand: z.string().min(1),
});
export const brandsBodySchema = z.object({
  responseCode: z.literal(200),
  brands: z.array(brandSchema),
});
export type BrandsBody = z.infer<typeof brandsBodySchema>;

// Field names as observed on 2026-11-20: the read endpoint uses birth_day / first_name and omits password and mobile number.
export const userDetailSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  email: z.string(),
  title: z.string(),
  birth_day: z.string(),
  birth_month: z.string(),
  birth_year: z.string(),
  first_name: z.string(),
  last_name: z.string(),
  company: z.string(),
  address1: z.string(),
  address2: z.string(),
  country: z.string(),
  state: z.string(),
  city: z.string(),
  zipcode: z.string(),
});
export type UserDetail = z.infer<typeof userDetailSchema>;

export const userDetailBodySchema = z.object({
  responseCode: z.literal(200),
  user: userDetailSchema,
});
export type UserDetailBody = z.infer<typeof userDetailBodySchema>;
