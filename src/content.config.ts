import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    client: z.string().optional(),
    category: z.string(),
    summary: z.string(),
    year: z.number().optional(),
    cover: z.string().optional(),
    gallery: z.array(z.string()).default([]),
    services: z.array(z.string()).default([]),
    results: z.array(z.string()).default([]),
    url: z.string().optional(),
    featured: z.boolean().default(false),
    order: z.number().default(100),
    // Drafts only show in `npm run dev` or when PUBLIC_SHOW_DRAFTS=1. They never reach production.
    draft: z.boolean().default(false),
  }),
});

const testimonials = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/testimonials' }),
  schema: z.object({
    quote: z.string(),
    name: z.string(),
    role: z.string().optional(),
    company: z.string().optional(),
    avatar: z.string().optional(),
    // Only entries marked approved are ever shown.
    approved: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

export const collections = { projects, testimonials };
