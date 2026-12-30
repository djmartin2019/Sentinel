import type { PrismaClient } from "@prisma/client";

import type { ValidSample } from "../grpc/validation.js";

/** Idempotent: a batch retried after a lost response doesn't create duplicates. */
export async function insertSamples(
  prisma: PrismaClient,
  hostId: string,
  samples: ValidSample[],
): Promise<void> {
  await prisma.hostSample.createMany({
    data: samples.map(({ timestampMs, ...metrics }) => ({
      hostId,
      sampledAt: new Date(timestampMs),
      ...metrics,
    })),
    skipDuplicates: true,
  });
}
