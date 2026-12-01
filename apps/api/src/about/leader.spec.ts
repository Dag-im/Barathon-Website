import { resolveLeader } from './leader';
import { restoreLeaderPrimary, CEO_HEADING } from '../seed/leader-and-legal';
import { PrismaService } from '../prisma/prisma.service';

type Row = { id: string; isPrimary: boolean; heading?: string; sortOrder?: number; status?: string };

/** Minimal Prisma double: findFirst returns the first row that satisfies the simple where clause used here. */
function fakePrisma(rows: Row[]) {
  const calls: Array<{ op: string; where: any }> = [];
  const matches = (row: Row, where: any): boolean => {
    if (where.isPrimary !== undefined && row.isPrimary !== where.isPrimary) return false;
    if (where.heading !== undefined && row.heading !== where.heading) return false;
    if (where.id !== undefined && row.id !== where.id) return false;
    if (where.status !== undefined && (row.status ?? 'PUBLISHED') !== where.status) return false;
    if (where.NOT && where.NOT.id === row.id) return false;
    return true;
  };
  const leaderMessage = {
    findFirst: async ({ where, orderBy }: any) => {
      calls.push({ op: 'findFirst', where });
      const found = rows.filter((r) => matches(r, where));
      if (orderBy) found.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      return found[0] ?? null;
    },
    updateMany: async ({ where, data }: any) => {
      calls.push({ op: 'updateMany', where });
      let count = 0;
      for (const r of rows) if (matches(r, where)) {
        r.isPrimary = data.isPrimary;
        count += 1;
      }
      return { count };
    },
    update: async ({ where, data }: any) => {
      calls.push({ op: 'update', where });
      const row = rows.find((r) => r.id === where.id) as Row;
      Object.assign(row, data);
      return row;
    },
  };
  return { prisma: { client: { leaderMessage } } as unknown as PrismaService, calls };
}

describe('leader message fallback (F1)', () => {
  it('uses the published primary when there is one', async () => {
    const { prisma } = fakePrisma([
      { id: 'a', isPrimary: false, sortOrder: 0 },
      { id: 'primary', isPrimary: true, sortOrder: 5 },
    ]);
    expect(((await resolveLeader(prisma)) as unknown as Row).id).toBe('primary');
  });

  it('falls back to the first published message by sortOrder when no primary is live', async () => {
    const { prisma } = fakePrisma([
      { id: 'late', isPrimary: false, sortOrder: 3 },
      { id: 'first', isPrimary: false, sortOrder: 1 },
    ]);
    expect(((await resolveLeader(prisma)) as unknown as Row).id).toBe('first');
  });

  it('returns null when nothing is published', async () => {
    const { prisma } = fakePrisma([]);
    expect(await resolveLeader(prisma)).toBeNull();
  });
});

describe('seed restores the primary flag without touching content (F1)', () => {
  it('does nothing while a live primary exists', async () => {
    const { prisma, calls } = fakePrisma([{ id: 'ceo', isPrimary: true, heading: CEO_HEADING }]);
    expect(await restoreLeaderPrimary(prisma)).toBeNull();
    expect(calls.some((c) => c.op === 'update' || c.op === 'updateMany')).toBe(false);
  });

  it('flags the seeded CEO message, clearing any draft primary first', async () => {
    const rows: Row[] = [
      { id: 'draft-primary', isPrimary: true, heading: 'E2E Leader', sortOrder: 0, status: 'DRAFT' },
      { id: 'ceo', isPrimary: false, heading: CEO_HEADING, sortOrder: 9 },
    ];
    const { prisma } = fakePrisma(rows);
    expect(await restoreLeaderPrimary(prisma)).toBe('ceo');
    expect(rows.find((r) => r.id === 'ceo')?.isPrimary).toBe(true);
    expect(rows.find((r) => r.id === 'draft-primary')?.isPrimary).toBe(false);
  });

  it('falls back to the first published message when the seeded heading was edited away', async () => {
    const rows: Row[] = [{ id: 'renamed', isPrimary: false, heading: 'Message from the chair', sortOrder: 2 }];
    const { prisma } = fakePrisma(rows);
    expect(await restoreLeaderPrimary(prisma)).toBe('renamed');
  });
});
