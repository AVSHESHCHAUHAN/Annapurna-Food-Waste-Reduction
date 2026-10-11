import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Auth tokens go in the device keychain/keystore on native.
 *
 * SecureStore has no web implementation, so the web build falls back to
 * AsyncStorage (localStorage). That is a real downgrade in protection, which
 * is why the web build should only ever hold short-lived tokens — the
 * backend is what enforces session expiry, not the client.
 */
const useSecureStore = Platform.OS !== 'web';

export const secureStorage = {
  async get(key: string): Promise<string | null> {
    try {
      return useSecureStore ? await SecureStore.getItemAsync(key) : await AsyncStorage.getItem(key);
    } catch {
      return null;
    }
  },

  async set(key: string, value: string): Promise<void> {
    try {
      if (useSecureStore) await SecureStore.setItemAsync(key, value);
      else await AsyncStorage.setItem(key, value);
    } catch {
      // Storage being unavailable must never crash sign-in; the session
      // simply won't survive an app restart.
    }
  },

  async remove(key: string): Promise<void> {
    try {
      if (useSecureStore) await SecureStore.deleteItemAsync(key);
      else await AsyncStorage.removeItem(key);
    } catch {
      // Ignore — signing out locally is best-effort.
    }
  },
};
