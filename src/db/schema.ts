import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { ContractData } from "@/features/contracts/domain";
import type { FlyerData } from "@/features/flyers/domain";
import type { QuotationData } from "@/features/quotations/domain";
import type { ReceiptPayment } from "@/features/receipts/domain";

const timestamps = () => ({
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
export const trips = pgTable("trips", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  imageUrl: text("image_url").notNull(),
  pdfUrl: text("pdf_url").notNull(),
  featured: boolean("featured").notNull().default(false),
  ...timestamps(),
});
export const passengerPhotos = pgTable("passenger_photos", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  imageUrl: text("image_url").notNull(),
  ...timestamps(),
});
export const comments = pgTable("comments", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  trip: text("trip").notNull(),
  text: text("text").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
export const admins = pgTable("app_admins", {
  userId: uuid("user_id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const privateSchema = pgSchema("stg_private");
export const flyers = privateSchema
  .table("flyers", {
    id: uuid("id").primaryKey(),
    data: jsonb("data").$type<FlyerData>().notNull(),
    createdBy: uuid("created_by").notNull(),
    ...timestamps(),
  })
  .enableRLS();

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});
export const contractCounter = privateSchema
  .table("contract_counter", {
    id: integer("id").primaryKey(),
    nextNumber: integer("next_number").notNull(),
  })
  .enableRLS();
export const contracts = privateSchema
  .table(
    "contracts",
    {
      id: uuid("id").primaryKey().defaultRandom(),
      number: integer("number").notNull(),
      version: integer("version").notNull(),
      previousId: uuid("previous_id"),
      requestId: uuid("request_id").unique().notNull(),
      fingerprint: text("fingerprint").notNull(),
      createdBy: uuid("created_by").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true })
        .defaultNow()
        .notNull(),
      destination: text("destination").notNull(),
      passengerNames: text("passenger_names").notNull(),
      passengerDnis: text("passenger_dnis").notNull(),
      data: jsonb("data").$type<ContractData>().notNull(),
      templateVersion: text("template_version").notNull().default("v1"),
    },
    (t) => [
      uniqueIndex("contract_number_version_idx").on(t.number, t.version),
      index("contract_previous_idx").on(t.previousId),
      check(
        "contract_number_version_rules",
        sql`${t.number} between 1 and 999999 and ${t.version} between 1 and 9999 and ((${t.version} = 1 and ${t.previousId} is null) or (${t.version} > 1 and ${t.previousId} is not null))`,
      ),
    ],
  )
  .enableRLS();
export const contractDocuments = privateSchema
  .table("contract_documents", {
    contractId: uuid("contract_id")
      .primaryKey()
      .references(() => contracts.id),
    content: bytea("content").notNull(),
    sha256: text("sha256").notNull(),
  })
  .enableRLS();
export const quotationCounter = privateSchema
  .table("quotation_counter", {
    id: integer("id").primaryKey(),
    nextNumber: integer("next_number").notNull(),
  })
  .enableRLS();
export const quotations = privateSchema
  .table(
    "quotations",
    {
      id: uuid("id").primaryKey().defaultRandom(),
      number: integer("number").unique().notNull(),
      requestId: uuid("request_id").unique().notNull(),
      fingerprint: text("fingerprint").notNull(),
      createdBy: uuid("created_by").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true })
        .notNull()
        .defaultNow(),
      expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
      passenger: text("passenger").notNull(),
      destination: text("destination").notNull(),
      data: jsonb("data").$type<QuotationData>().notNull(),
      templateVersion: text("template_version").notNull().default("v1"),
    },
    (t) => [
      check("quotation_number_positive", sql`${t.number} between 1 and 999999`),
    ],
  )
  .enableRLS();
export const quotationDocuments = privateSchema
  .table("quotation_documents", {
    quotationId: uuid("quotation_id")
      .primaryKey()
      .references(() => quotations.id),
    content: bytea("content").notNull(),
    sha256: text("sha256").notNull(),
  })
  .enableRLS();
export const receiptCounter = privateSchema.table("receipt_counter", {
  id: integer("id").primaryKey(),
  nextNumber: integer("next_number").notNull(),
  initialized: boolean("initialized").notNull().default(false),
});
export const receipts = privateSchema.table("receipts", {
  id: uuid("id").primaryKey().defaultRandom(),
  number: integer("number").unique().notNull(),
  requestId: uuid("request_id").unique().notNull(),
  fingerprint: text("fingerprint").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  createdBy: uuid("created_by").notNull(),
  client: text("client").notNull(),
  currency: text("currency").$type<"ARS" | "USD">().notNull(),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  exchangeRate: numeric("exchange_rate", { precision: 14, scale: 6 }).notNull(),
  totalArs: numeric("total_ars", { precision: 18, scale: 2 }).notNull(),
  reservation: text("reservation").notNull(),
  passengers: integer("passengers").notNull(),
  travelDate: date("travel_date").notNull(),
  destination: text("destination").notNull(),
  paymentMethod: text("payment_method").notNull(),
  paymentDetails: text("payment_details"),
  payments: jsonb("payments").$type<ReceiptPayment[]>().notNull().default([]),
  rateSource: text("rate_source").notNull(),
  quoteUpdatedAt: timestamp("quote_updated_at", { withTimezone: true }),
  templateVersion: text("template_version").notNull().default("v1"),
});
export const receiptDocuments = privateSchema.table("receipt_documents", {
  receiptId: uuid("receipt_id")
    .primaryKey()
    .references(() => receipts.id),
  content: bytea("content").notNull(),
  sha256: text("sha256").notNull(),
});
export const receiptShares = privateSchema.table(
  "receipt_shares",
  {
    tokenHash: text("token_hash").primaryKey(),
    receiptId: uuid("receipt_id")
      .notNull()
      .references(() => receipts.id),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdBy: uuid("created_by").notNull(),
  },
  (table) => [index("receipt_share_receipt_idx").on(table.receiptId)],
);

export const expenses = privateSchema
  .table(
    "expenses",
    {
      id: uuid("id").primaryKey().defaultRandom(),
      requestId: uuid("request_id").unique().notNull(),
      fingerprint: text("fingerprint").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true })
        .defaultNow()
        .notNull(),
      createdBy: uuid("created_by").notNull(),
      paidOn: date("paid_on").notNull(),
      payee: text("payee").notNull(),
      concept: text("concept").notNull(),
      category: text("category").notNull(),
      currency: text("currency").$type<"ARS" | "USD">().notNull(),
      amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
      exchangeRate: numeric("exchange_rate", {
        precision: 14,
        scale: 6,
      }).notNull(),
      totalArs: numeric("total_ars", { precision: 18, scale: 2 }).notNull(),
      paymentMethod: text("payment_method").notNull(),
      reference: text("reference").notNull().default(""),
      notes: text("notes").notNull().default(""),
      voidedAt: timestamp("voided_at", { withTimezone: true }),
      voidedBy: uuid("voided_by"),
      voidReason: text("void_reason"),
    },
    (table) => [
      index("expense_paid_on_idx").on(table.paidOn),
      check(
        "expense_money_rules",
        sql`${table.currency} in ('ARS','USD') and ${table.amount} > 0 and ${table.exchangeRate} > 0 and (${table.currency} <> 'ARS' or ${table.exchangeRate} = 1) and ${table.totalArs} = round(${table.amount} * ${table.exchangeRate}, 2)`,
      ),
      check(
        "expense_text_rules",
        sql`length(trim(${table.payee})) between 1 and 120 and length(trim(${table.concept})) between 1 and 200`,
      ),
      check(
        "expense_void_rules",
        sql`(${table.voidedAt} is null and ${table.voidedBy} is null and ${table.voidReason} is null) or (${table.voidedAt} is not null and ${table.voidedBy} is not null and ${table.voidReason} is not null and length(trim(${table.voidReason})) between 3 and 300)`,
      ),
    ],
  )
  .enableRLS();
