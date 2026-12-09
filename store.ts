import { FirestoreStore, hasFirebaseServerCredentials } from './firestoreStore';
import { SqliteStore } from './sqliteStore';
import type { StoreAdapter } from './storeTypes';

let storeInstance: StoreAdapter | null = null;
let initPromise: Promise<StoreAdapter> | null = null;

export function isServerlessPlatform(): boolean {
  return Boolean(process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

export async function getStore(): Promise<StoreAdapter> {
  if (storeInstance) {
    return storeInstance;
  }

  if (!initPromise) {
    initPromise = (async () => {
      if (hasFirebaseServerCredentials()) {
        const firestore = new FirestoreStore();
        await firestore.init();
        storeInstance = firestore;
        return firestore;
      }

      if (isServerlessPlatform()) {
        throw new Error(
          'CONFIG_MISSING:يرجى إضافة متغيرات Firebase (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY) في إعدادات البيئة على Vercel أو Netlify لتشغيل قاعدة البيانات الدائمة.'
        );
      }

      const sqlite = new SqliteStore();
      await sqlite.init();
      storeInstance = sqlite;
      return sqlite;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }

  return initPromise;
}
