import { and, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { conversationParticipants, conversations, notifications, reminderRules, reminders } from "../../../db/schema";

type Db = ReturnType<typeof getDb>;
type WorkflowType = "visit" | "consultation" | "contract";

export async function notifyWorkflow(db: Db, accountIds: Array<string | null | undefined>, type: string, title: string, body: string, link: string, createdAt: Date) {
  const recipients = [...new Set(accountIds.filter(Boolean) as string[])];
  if (!recipients.length) return;
  await db.insert(notifications).values(recipients.map(accountId => ({
    id: `N-${crypto.randomUUID()}`, accountId, type, title, body, link, readAt: null, createdAt,
  })));
}

export async function replaceWorkflowReminders(db: Db, eventType: WorkflowType, eventId: string, scheduledAt: Date | null, accountIds: Array<string | null | undefined>, createdAt: Date) {
  await db.update(reminders).set({ status: "cancelled", lockedAt: null, lockToken: null }).where(and(eq(reminders.eventType, eventType), eq(reminders.eventId, eventId), eq(reminders.status, "pending")));
  if (!scheduledAt) return 0;
  const rule = (await db.select().from(reminderRules).where(eq(reminderRules.eventType, eventType)).limit(1))[0];
  if (rule?.enabled === false) return 0;
  const recipients = [...new Set(accountIds.filter(Boolean) as string[])];
  if (!recipients.length) return 0;
  const leadMinutes = rule?.leadMinutes ?? 120;
  const channel = rule?.channel ?? "both";
  const reminderAt = new Date(Math.max(createdAt.getTime(), scheduledAt.getTime() - leadMinutes * 60_000));
  await db.insert(reminders).values(recipients.map(accountId => ({
    id: `R-${crypto.randomUUID()}`, accountId, eventType, eventId, channel,
    scheduledAt: reminderAt, sentAt: null, status: "pending" as const,
    lockedAt: null, lockToken: null, createdAt,
  })));
  return recipients.length;
}

export async function cancelWorkflowReminders(db: Db, eventType: WorkflowType, eventId: string) {
  await db.update(reminders).set({ status: "cancelled", lockedAt: null, lockToken: null }).where(and(eq(reminders.eventType, eventType), eq(reminders.eventId, eventId), eq(reminders.status, "pending")));
}

export async function createWorkflowConversation(db: Db, eventType: WorkflowType, eventId: string, propertyId: string | null, agencyId: string | null, customerAccountId: string, consultantAccountId: string | null, createdAt: Date) {
  if (!consultantAccountId) return null;
  const subject = eventType === "visit" ? `هماهنگی بازدید ${eventId}` : eventType === "contract" ? `هماهنگی قرارداد ${eventId}` : `هماهنگی مشاوره ${eventId}`;
  const advisorThread = eventType === "visit" || eventType === "consultation";
  const matches = await db.select({ id: conversations.id }).from(conversations).where(eq(conversations.subject, subject));
  for (const match of matches) {
    if (!advisorThread) return match.id;
    const members = await db.select().from(conversationParticipants).where(eq(conversationParticipants.conversationId,match.id));
    if (members.length===2 && members.some(m=>m.accountId===customerAccountId) && members.some(m=>m.accountId===consultantAccountId)) return match.id;
  }
  // Keep the new advisor out of the previous advisor's private thread.
  const conversationId = advisorThread ? `CHAT-${eventId}-${consultantAccountId}` : `CHAT-${crypto.randomUUID()}`;
  const inserted = await db.insert(conversations).values({
    id: conversationId, kind: eventType === "visit" ? "visit" : eventType === "contract" ? "contract" : "property",
    subject,
    propertyId, agencyId, status: "open", createdAt, updatedAt: createdAt,
  }).onConflictDoNothing().returning({id:conversations.id});
  if(!inserted.length) return conversationId;
  await db.insert(conversationParticipants).values([
    { id: `CP-${crypto.randomUUID()}`, conversationId, accountId: customerAccountId, role: "user", lastReadAt: null, joinedAt: createdAt },
    { id: `CP-${crypto.randomUUID()}`, conversationId, accountId: consultantAccountId, role: "consultant", lastReadAt: null, joinedAt: createdAt },
  ]);
  return conversationId;
}
