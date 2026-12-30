import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const faq = z.object({ q: z.string(), a: z.string() });

const seo = {
  metaTitle: z.string().max(60),
  metaDescription: z.string().max(160),
};

const services = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/services' }),
  schema: z.object({
    ...seo,
    title: z.string(),
    h1: z.string(),
    summary: z.string(),
    cta: z.string().default('Book a call'),
    order: z.number().default(99),
    highlights: z.array(z.string()).default([]),
    faqs: z.array(faq).default([]),
    tool: z.string().optional(),
    updated: z.coerce.date(),
  }),
});

const cities = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/cities' }),
  schema: z.object({
    ...seo,
    city: z.string(),
    state: z.enum(['Gujarat', 'Maharashtra']),
    h1: z.string(),
    intro: z.string(),
    areas: z.array(z.string()).default([]),
    audiences: z.array(z.object({ title: z.string(), text: z.string() })).default([]),
    faqs: z.array(faq).default([]),
    hq: z.boolean().default(false),
    order: z.number().default(99),
    updated: z.coerce.date(),
  }),
});

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    ...seo,
    title: z.string(),
    excerpt: z.string(),
    category: z.enum(['Mutual Funds', 'SIP', 'Goal-based Investing', 'Regular Income']),
    author: z.string().default('Wisely Invest Research Desk'),
    reviewedBy: z.string().optional(),
    published: z.coerce.date(),
    updated: z.coerce.date().optional(),
    cover: z.string().optional(),
    draft: z.boolean().default(false),
    faqs: z.array(faq).default([]),
  }),
});

// Decap writes an empty string when an optional field is cleared.
const optionalText = z.string().optional().transform((v) => v?.trim() || undefined);

// New fund offers, edited in the CMS (public/admin/config.yml > nfos). The body is "About the fund".
const nfos = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/nfos' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    enabled: z.boolean().default(true),
    tags: z.array(z.string()).default([]),
    presentation: optionalText, // path of the uploaded file, offered as a download
    reasons: optionalText, // Markdown
    faqs: z.array(faq).default([]), // answers are Markdown
    knowMore: optionalText, // Markdown
    demo: z.boolean().default(false), // fictional fund, shown with a notice
  }).refine((n) => n.endDate >= n.startDate, { message: 'endDate must not be before startDate' }),
});

const testimonials = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/testimonials' }),
  schema: z.object({
    name: z.string(),
    city: z.string(),
    rating: z.number().min(1).max(5).default(5),
    quote: z.string(),
    source: z.string().default('Google review'),
  }),
});

const team = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/team' }),
  schema: z.object({
    name: z.string(),
    role: z.string(),
    credentials: z.array(z.string()).default([]),
    photo: z.string().optional(),
    order: z.number().default(99),
  }),
});

export const collections = { services, cities, posts, nfos, testimonials, team };
