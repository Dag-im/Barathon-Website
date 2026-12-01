import { PrismaService } from '../prisma/prisma.service';

/**
 * Prefixes of rows created by the end-to-end and QA runs. Matching is case-sensitive on purpose: "Qatar"
 * or "Quality" never match "QA", and the lowercase slug prefixes only match slugs written by those runs.
 */
export const TEST_PREFIXES = ['E2E', 'QA', 'e2e-', 'qa-'] as const;

const startsWithTestPrefix = (fields: string[]) => ({
  OR: fields.flatMap((field) => TEST_PREFIXES.map((prefix) => ({ [field]: { startsWith: prefix } }))),
});

export interface CleanResult {
  dryRun: boolean;
  deleted: Record<string, number>;
}

/**
 * Deletes rows created by test runs (see TEST_PREFIXES) from the development database. It refuses to run when
 * NODE_ENV is production. Trashed rows are included. Children go first, so the foreign keys are satisfied. The
 * whole cleanup is one transaction, so a failure leaves the data unchanged.
 */
export async function cleanTestData(prisma: PrismaService, options: { dryRun: boolean; nodeEnv: string }): Promise<CleanResult> {
  if (options.nodeEnv === 'production') throw new Error('db:clean-test-data refuses to run when NODE_ENV=production');
  const db = prisma.client;
  // deletedAt: undefined disables the soft-delete read filter, so trashed test rows are found too.
  const all = { deletedAt: undefined };
  const targets = {
    video: { where: { ...all, ...startsWithTestPrefix(['title']) } },
    product: { where: { ...all, ...startsWithTestPrefix(['title', 'slug']) } },
    brand: { where: { ...all, ...startsWithTestPrefix(['name', 'slug']) } },
    productCategory: { where: { ...all, ...startsWithTestPrefix(['name', 'slug']) } },
    service: { where: { ...all, ...startsWithTestPrefix(['title', 'slug']) } },
    post: { where: { ...all, ...startsWithTestPrefix(['title', 'slug']) } },
    faqGroup: { where: { ...all, ...startsWithTestPrefix(['title', 'slug']) } },
    testimonial: { where: { ...all, ...startsWithTestPrefix(['personName']) } },
    leaderMessage: { where: { ...all, ...startsWithTestPrefix(['name']) } },
    subsidiary: { where: { ...all, ...startsWithTestPrefix(['name', 'slug']) } },
    page: { where: { ...all, isSystem: false, ...startsWithTestPrefix(['title', 'slug']) } },
    redirect: {
      where: {
        OR: ['/qa-', '/e2e-', '/QA', '/E2E'].flatMap((p) => [{ sourcePath: { contains: p } }, { targetPath: { contains: p } }]),
      },
    },
    contactMessage: { where: { ...all, ...startsWithTestPrefix(['name']) } },
    media: { where: { ...all, ...startsWithTestPrefix(['originalName', 'title']) } },
    user: { where: { OR: [{ email: { startsWith: 'qa-' } }, { email: { startsWith: 'e2e-' } }] } },
  } as const;

  const deleted: Record<string, number> = {};
  const counts = await Promise.all(Object.entries(targets).map(async ([name, target]) => [name, await (db as any)[name].count({ where: target.where })] as const));
  for (const [name, count] of counts) deleted[name] = count;
  // Test media can still be attached to real products (product_images is a restrict foreign key), so those links go too.
  const testMediaIds = (await db.media.findMany({ where: targets.media.where, select: { id: true } })).map((m) => m.id);
  deleted.productImage = testMediaIds.length ? await db.productImage.count({ where: { mediaId: { in: testMediaIds } } }) : 0;
  if (options.dryRun) return { dryRun: true, deleted };

  await db.$transaction(async (tx: any) => {
    // Refuse to remove every administrator, whatever the patterns match.
    const remaining = (await tx.user.count({ where: { NOT: targets.user.where } })) as number;
    if (remaining === 0) throw new Error('refusing to delete every administrator account');

    const ids = async (name: keyof typeof targets) => (await tx[name].findMany({ where: targets[name].where, select: { id: true } })).map((r: { id: string }) => r.id);
    const removed: string[] = [];
    for (const name of ['video', 'product', 'brand', 'productCategory', 'service', 'post', 'faqGroup', 'testimonial', 'leaderMessage', 'subsidiary', 'page', 'redirect', 'contactMessage', 'media', 'user'] as const) {
      const rowIds = name === 'redirect' ? [] : await ids(name);
      if (name === 'user') {
        await tx.user.deleteMany({ where: targets.user.where });
      } else if (name === 'media') {
        await tx.productImage.deleteMany({ where: { mediaId: { in: testMediaIds } } });
        await tx.media.deleteMany({ where: targets.media.where });
      } else {
        await tx[name].deleteMany({ where: targets[name].where });
      }
      removed.push(...rowIds);
    }
    // Rows the deleted entities left behind in side tables (no foreign keys there).
    if (removed.length) {
      await tx.seoMeta.deleteMany({ where: { entityId: { in: removed } } });
      await tx.contentRevision.deleteMany({ where: { entityId: { in: removed } } });
      await tx.mediaRef.deleteMany({ where: { entityId: { in: removed } } });
    }
  });
  return { dryRun: false, deleted };
}
