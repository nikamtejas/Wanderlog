import { router, Tabs } from 'expo-router';
import { View } from 'react-native';

import { fonts, Icon, selectionFeedback, useTheme, type IconName } from '@/components/ui';
import { strings } from '@/lib/strings';

import { useSyncHomeCurrency } from '../auth/useSyncHomeCurrency';

type TabConfig = { name: string; title: string; icon: IconName; activeIcon: IconName };

const tabs: TabConfig[] = [
  { name: 'map', title: strings.tabs.map, icon: 'map-outline', activeIcon: 'map' },
  { name: 'trips', title: strings.tabs.trips, icon: 'albums-outline', activeIcon: 'albums' },
  { name: 'add', title: strings.tabs.add, icon: 'add', activeIcon: 'add' },
  { name: 'feed', title: strings.tabs.feed, icon: 'newspaper-outline', activeIcon: 'newspaper' },
  {
    name: 'profile',
    title: strings.tabs.profile,
    icon: 'person-circle-outline',
    activeIcon: 'person-circle',
  },
];

export function TabsLayout() {
  const { colors } = useTheme();
  useSyncHomeCurrency();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line },
        tabBarLabelStyle: { fontFamily: fonts.sansMedium, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.canvas },
      }}
      screenListeners={{ tabPress: () => selectionFeedback() }}
    >
      {tabs.map((tab) =>
        tab.name === 'add' ? (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{
              title: tab.title,
              tabBarAccessibilityLabel: strings.tabs.addLabel,
              tabBarIcon: () => (
                <View className="h-9 w-9 items-center justify-center rounded-full bg-accent">
                  <Icon name="add" size={24} color={colors.onAccent} />
                </View>
              ),
            }}
            listeners={{
              // "+" opens the create sheet instead of switching tabs.
              tabPress: (event) => {
                event.preventDefault();
                router.push('/create');
              },
            }}
          />
        ) : (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{
              title: tab.title,
              tabBarIcon: ({ focused }) => (
                <Icon
                  name={focused ? tab.activeIcon : tab.icon}
                  size={24}
                  color={focused ? colors.accent : colors.inkMuted}
                />
              ),
            }}
          />
        ),
      )}
    </Tabs>
  );
}
