// Здесь экспортируются модели базы данных; отдельные таблицы удобнее держать в собственных файлах.
// Для новой модели добавьте экспорт, например: export * from "./posts".
//
// Шаблон объявления таблицы, схемы вставки и типов:
//   import { pgTable, text, serial } from "drizzle-orm/pg-core";
//   import { createInsertSchema } from "drizzle-zod";
//   import { z } from "zod/v4";
//
//   export const postsTable = pgTable("posts", {
//     id: serial("id").primaryKey(),
//     title: text("title").notNull(),
//   });
//
//   export const insertPostSchema = createInsertSchema(postsTable).omit({ id: true });
//   export type InsertPost = z.infer<typeof insertPostSchema>;
//   export type Post = typeof postsTable.$inferSelect;

export {}