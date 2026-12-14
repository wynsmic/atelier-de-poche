import { CRITERIA } from '@atelier/shared'
import { z } from 'zod'

/** Validation des entrées HTTP (le contrat de types vit dans @atelier/shared). */

const text = (max = 2000) => z.string().trim().max(max)
const money = z.number().finite().nonnegative().max(1_000_000)
const list = z.array(text(300)).max(50)

export const requirementSchema = z.object({
  description: text(5000),
  objectives: list,
  budgetEur: money,
  constraints: list,
  brandPreferences: list,
  qualityLevel: z.enum(['eco', 'balanced', 'pro']),
  alreadyOwned: text(3000),
  deadline: z.string().date().nullable(),
  country: z.string().trim().length(2).toUpperCase(),
})

export const projectSchema = z.object({ name: text(120).min(1), requirement: requirementSchema })
export const projectPatchSchema = z.object({ name: text(120).min(1).optional(), requirement: requirementSchema.partial().optional() })

export const packageSchema = z.object({
  name: text(120).min(1),
  description: text(),
  goal: text(),
  budgetEur: money,
  priority: z.enum(['high', 'medium', 'low']),
})
export const deletePackageSchema = z.object({ moveTo: z.string().nullable().default(null) })
export const reorderSchema = z.object({ ids: z.array(z.string()).min(1) })
export const mergeSchema = z.object({ into: z.string().min(1) })
export const dependencySchema = z.object({ fromPackageId: z.string(), toPackageId: z.string(), note: text(300).default('') })

export const needSchema = z.object({
  label: text(160).min(1),
  role: z.enum(['essential', 'optional', 'accessory', 'consumable']),
  quantity: z.number().int().min(1).max(999),
  notes: text(),
  parentNeedId: z.string().nullable(),
  mandatory: z.boolean(),
})
export const needPatchSchema = needSchema.partial().extend({ packageIds: z.array(z.string()).optional() })

const score = z.number().int().min(1).max(5).nullable()
export const productSchema = z.object({
  name: text(160).min(1),
  brand: text(80),
  reference: text(80),
  category: text(80),
  description: text(),
  targetPriceEur: money.nullable(),
  specs: z.array(z.object({ label: text(80).min(1), value: text(200) })).max(40),
  powerSource: z.enum(['corded', 'cordless', 'manual', 'none']),
  platform: text(80).nullable(),
  bundledBatteries: z.number().int().min(0).max(10),
  bundledCharger: z.boolean(),
  scores: z.object(Object.fromEntries(CRITERIA.map((c) => [c, score])) as Record<(typeof CRITERIA)[number], typeof score>),
  rationale: text(),
  imageUrl: z
    .string()
    .trim()
    .max(2000)
    .refine((u) => u.startsWith('/products/') || /^https?:\/\//.test(u), 'Image : chemin /products/… ou URL http(s)')
    .nullable()
    .default(null),
  usedPrice: z
    .object({
      lowEur: money,
      highEur: money,
      targetEur: money,
      estimate: z.boolean(),
      source: text(300),
      checkedAt: z.string().date().nullable(),
    })
    .nullable()
    .default(null),
})
export const ownedSchema = z.object({
  productId: z.string().nullable().default(null),
  name: text(160).default(''),
  brand: text(80).default(''),
  reference: text(80).default(''),
  note: text(300).default(''),
})
export const statusSchema = z.object({ status: z.enum(['candidate', 'selected', 'bought', 'dropped', 'owned']) })

export const offerSchema = z.object({
  merchant: text(120).min(1),
  url: z.union([z.literal(''), z.string().url().max(2000)]),
  priceEur: money,
  shippingEur: money,
  feesEur: money,
  country: z.string().trim().length(2).toUpperCase(),
  shipsToUser: z.boolean().nullable(),
  availability: z.enum(['in_stock', 'delay', 'out_of_stock', 'unknown']),
  returnPolicy: text(300),
  warrantyMonths: z.number().int().min(0).max(240).nullable(),
  checkedAt: z.string().date().nullable(),
  note: text(300).default(''),
})

export const purchaseSchema = z.object({
  offerId: z.string().nullable(),
  merchant: text(120).min(1),
  paidEur: money,
  date: z.string().date(),
})

export const applyProposalSchema = z.object({ keys: z.array(z.string()).min(1) })
export const decomposeSchema = z.object({ instruction: text(1000).optional() })

export const usedAdSchema = z.object({
  raw: z.object({
    url: z.string().url().refine((u) => new URL(u).hostname === 'www.leboncoin.fr', 'Seules les annonces Leboncoin sont prises en charge'),
    title: text(300),
    body: text(20000),
    price: z.number().nonnegative().nullable(),
    city: text(120).nullable(),
    zipcode: text(12).nullable(),
    date: z.string().max(40).nullable(),
    seller: z.enum(['pro', 'private']).nullable(),
    sellerName: text(120).nullable(),
    image: z.string().url().max(2000).nullable(),
    attributes: z.record(z.string(), z.string().max(500)),
  }),
})
export const candidateUrlsSchema = z.object({ urls: z.array(z.string().url().max(500)).max(30) })

export const usedAdNotesSchema = z.object({ userNotes: text(2000) })

export const decisionSchema = z.object({
  decision: z
    .object({
      date: z.string().date(),
      label: text(300).min(1),
      merchant: text(160).min(1),
      paidEur: money,
      usedAdId: z.string().nullable(),
      note: text(1000),
    })
    .nullable(),
})
