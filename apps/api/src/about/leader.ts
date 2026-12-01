import { LIVE } from '../common/content/refs';
import { PrismaService } from '../prisma/prisma.service';

/**
 * The leader message shown on the About page. The flagged primary wins when it is published and due.
 * Without a published primary, the first published message by sort order is shown, so the section
 * never goes blank while a published message exists (F1).
 */
export async function resolveLeader(prisma: PrismaService, now: Date = new Date()) {
  const db = prisma.client;
  const primary = await db.leaderMessage.findFirst({ where: { isPrimary: true, ...LIVE(now) }, orderBy: { updatedAt: 'desc' } });
  if (primary) return primary;
  return db.leaderMessage.findFirst({ where: { ...LIVE(now) }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
}
