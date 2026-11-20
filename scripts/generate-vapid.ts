// Prints a fresh VAPID key pair. Run: npm run vapid:generate
// Each value goes into its own secret; paste ONLY the value line, not the label.
import { generateVapidKeys } from "../src/shared/vapid-keys.ts";

const { publicKey, privateKey } = await generateVapidKeys();
console.log(`
1) npx wrangler secret put VAPID_PUBLIC_KEY
   At the prompt, paste this line:

${publicKey}

2) npx wrangler secret put VAPID_PRIVATE_KEY
   At the prompt, paste this line (from { to }):

${privateKey}

Set BOTH from the same run: the two keys are a pair.
`);
