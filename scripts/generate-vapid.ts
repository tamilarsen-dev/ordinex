// Prints a fresh VAPID key pair. Run: npm run vapid:generate
// Then: npx wrangler secret put VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (paste each value).
import { generateVapidKeys } from "../src/shared/vapid-keys.ts";

const { publicKey, privateKey } = await generateVapidKeys();
console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
