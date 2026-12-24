import { createServer } from "./app.js";

const port = Number(process.env.PORT) || 8080;
await createServer().listen(port);
console.log(`Stjernebyggerne kjører på port ${port}`);
