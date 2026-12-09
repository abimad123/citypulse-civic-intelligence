import { useCallback, useEffect, useState } from 'react';
import { fetchPushPublicKey, removePushSubscription, savePushSubscription, USE_MOCK_API } from '../services/api';

function decodeKey(key: string) {
  const pad = '='.repeat((4 - key.length % 4) % 4);
  const raw = atob((key + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

export function usePushNotifications(userId?: string) {
  const [state, setState] = useState<'unsupported' | 'idle' | 'subscribed' | 'disabled' | 'error'>('idle');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      setState('unsupported');
      return;
    }
    navigator.serviceWorker.register('/sw.js').then(async (reg) => {
      const sub = await reg.pushManager.getSubscription();
      if (sub) await savePushSubscription(sub);
      setState(sub ? 'subscribed' : 'idle');
    }).catch(() => setState('error'));
  }, [userId]);

  const enable = useCallback(async () => {
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setState('disabled');
        return false;
      }
      const { publicKey } = await fetchPushPublicKey();
      if (!publicKey) throw new Error('Push notifications are not configured on this server.');
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(publicKey) });
      await savePushSubscription(sub);
      setState('subscribed');
      return true;
    } catch {
      setState('error');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState('idle');
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, enable, disable, enabled: state === 'subscribed', supported: state !== 'unsupported', mock: USE_MOCK_API };
}
