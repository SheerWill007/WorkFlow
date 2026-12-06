import { createPrismaClient } from './prisma-client.mjs';

/**
 * One Prisma client per server process. In development the client is kept on
 * globalThis so hot reloads don't open a new set of connections each time.
 */
const globalForPrisma = globalThis;

// Set PRISMA_LOG_QUERIES=1 to print every SQL query while debugging.
const log =
  process.env.NODE_ENV === 'production'
    ? ['error']
    : process.env.PRISMA_LOG_QUERIES === '1'
      ? ['query', 'error', 'warn']
      : ['error', 'warn'];

const prisma = globalForPrisma.prisma ?? createPrismaClient({ log });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export { prisma };
export default prisma;
