import 'dotenv/config';
import { createApp } from './app.factory.js';

const app = await createApp();
await app.listen(process.env.PORT ?? 3000);
