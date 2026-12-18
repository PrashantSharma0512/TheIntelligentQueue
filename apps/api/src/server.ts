import http from 'http';
import { createApp } from './app';
import { env } from './shared/config/env';
import { prisma } from './shared/db/prisma';
import { broadcaster } from './shared/realtime/broadcaster';

const app = createApp();
const server = http.createServer(app);

broadcaster.init(server);

server.listen(env.PORT, () => {
  console.log(`Intelligent Queue API listening on http://localhost:${env.PORT}`);
});

async function shutdown() {
  console.log('Shutting down server...');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

