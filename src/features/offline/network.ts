import { onlineManager } from '@tanstack/react-query';
import * as Network from 'expo-network';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/** "Unknown" reachability (right after start) counts as online; a failed request will tell. */
export const isOnlineState = (state: Network.NetworkState) =>
  state.isConnected !== false && state.isInternetReachable !== false;

// TanStack Query pauses queries and mutations while offline. On the web it listens
// to the browser; on phones it needs to be told.
if (Platform.OS !== 'web') {
  onlineManager.setEventListener((setOnline) => {
    void Network.getNetworkStateAsync().then((state) => setOnline(isOnlineState(state)));
    const subscription = Network.addNetworkStateListener((state) =>
      setOnline(isOnlineState(state)),
    );
    return () => subscription.remove();
  });
}

export function useIsOnline() {
  return useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => onlineManager.isOnline(),
    () => true,
  );
}
