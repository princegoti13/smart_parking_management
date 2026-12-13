import http from "http";
import { createApp } from "./app.js";
import { connectDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import { initSocketServer } from "./sockets/socketService.js";
import { startCronJobs } from "./jobs/cronJobs.js";

async function bootstrap() {
  await connectDatabase();
  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);
  startCronJobs();

  httpServer.listen(env.PORT, () => {
    console.log(`[Server] ParkSmart AI backend running on http://localhost:${env.PORT}`);
    console.log(`[Server] Timezone: ${env.APP_TIMEZONE} | Mode: ${env.NODE_ENV}`);
  });
}

bootstrap().catch((err) => {
  console.error("[Server] Fatal startup failure:", err);
  process.exit(1);
});
