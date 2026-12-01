/**
 * Writes the shop config document (config/shop) with the built-in boards, so there is a
 * catalog to edit in the Firebase console. Leaves an existing document alone unless --force.
 *
 *   pnpm --filter @bao/functions seed:shop --project <project-id> [--force]
 *
 * Uses Application Default Credentials (`gcloud auth application-default login`, or
 * GOOGLE_APPLICATION_CREDENTIALS). With FIRESTORE_EMULATOR_HOST set it writes to the emulator.
 */
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { DEFAULT_BOARDS, SHOP_CONFIG } from '@bao/engine';

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const projectId = flag('--project') ?? process.env.GCLOUD_PROJECT;
const force = args.includes('--force');

async function main() {
  if (!projectId) throw new Error('Pass --project <project-id>');
  initializeApp({ projectId });
  const ref = getFirestore().collection(SHOP_CONFIG.collection).doc(SHOP_CONFIG.doc);
  if ((await ref.get()).exists && !force) {
    console.log(`${ref.path} already exists in ${projectId}; left alone (use --force to overwrite).`);
    return;
  }
  // Firestore rejects undefined fields: write plain JSON.
  await ref.set({ boards: JSON.parse(JSON.stringify(DEFAULT_BOARDS)) });
  console.log(`Wrote ${DEFAULT_BOARDS.length} boards to ${ref.path} in ${projectId}.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
