'use strict';

/**
 * Unit tests for src/config/firebase.js
 */

const { initFirebase, getIsFirebaseReady, getStorageBucket, getMessaging } = require('../../src/config/firebase');

describe('Firebase Configuration & Fallback (src/config/firebase.js)', () => {
  it('initializes Admin SDK storage and messaging offline with an ephemeral QA key', async () => {
    const { generateKeyPairSync } = require('node:crypto');
    const { deleteApp } = require('firebase-admin/app');
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const env = {
      FIREBASE_PROJECT_ID: 'qa-local',
      FIREBASE_CLIENT_EMAIL: 'test@example.invalid',
      FIREBASE_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }).replace(/\n/g, '\\n'),
      FIREBASE_STORAGE_BUCKET: 'qa-local.example.invalid',
    };
    const { firebaseApp } = initFirebase(env);
    try {
      expect(getIsFirebaseReady()).toBe(true);
      expect(initFirebase(env).firebaseApp).toBe(firebaseApp);
      expect(getStorageBucket().name).toBe(env.FIREBASE_STORAGE_BUCKET);
      expect(typeof getMessaging().sendEachForMulticast).toBe('function');
      expect(require('../../src/config/firebase').admin.messaging()).toBe(getMessaging());
    } finally {
      if (firebaseApp) await deleteApp(firebaseApp);
      initFirebase({});
    }
  });

  it('gracefully degrades to offline/mock mode when credentials are not configured', () => {
    const { firebaseApp, isFirebaseReady } = initFirebase({});
    expect(firebaseApp).toBeNull();
    expect(isFirebaseReady).toBe(false);
    expect(getIsFirebaseReady()).toBe(false);
    expect(getStorageBucket()).toBeNull();
    expect(getMessaging()).toBeNull();
  });

  it('handles escaped newline sequences in FIREBASE_PRIVATE_KEY without throwing', () => {
    // When credentials contain escaped newlines but are invalid PEM strings, it logs a warning and falls back
    const { isFirebaseReady } = initFirebase({
      FIREBASE_PROJECT_ID: 'test-project',
      FIREBASE_CLIENT_EMAIL: 'test@camso.iam.gserviceaccount.com',
      FIREBASE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQC7\\n-----END PRIVATE KEY-----\\n',
    });
    expect(isFirebaseReady).toBe(false);
  });
});
