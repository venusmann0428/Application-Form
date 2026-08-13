import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const applications = sqliteTable("applications", {
  email: text("email").primaryKey(),
  stage1Data: text("stage1_data").notNull().default("{}"),
  stage1SubmittedAt: text("stage1_submitted_at"),
  stage2Open: integer("stage2_open").notNull().default(0),
  stage2Data: text("stage2_data").notNull().default("{}"),
  stage2SubmittedAt: text("stage2_submitted_at"),
  updatedAt: text("updated_at").notNull(),
});

export const sessions = sqliteTable("sessions", {
  token: text("token").primaryKey(),
  role: text("role").notNull(),
  email: text("email").notNull(),
  expiresAt: text("expires_at").notNull(),
});

export const authAttempts = sqliteTable("auth_attempts", {
  key: text("key").primaryKey(),
  attempts: integer("attempts").notNull().default(0),
  windowStart: text("window_start").notNull(),
  lockedUntil: text("locked_until"),
});

export const invitations = sqliteTable(
  "invitations",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    email: text("email").notNull().unique(),
    position: text("position").notNull(),
    company: text("company").notNull(),
    verificationCode: text("verification_code").notNull(),
    codeExpiresAt: text("code_expires_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_invitations_email").on(table.email)],
);

export const uploads = sqliteTable(
  "uploads",
  {
    id: text("id").primaryKey(),
    applicationEmail: text("application_email").notNull(),
    documentCode: text("document_code").notNull(),
    objectKey: text("object_key").notNull(),
    filename: text("filename").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("idx_uploads_application_email").on(table.applicationEmail)],
);
