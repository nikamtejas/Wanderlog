import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Avatar,
  Button,
  Card,
  Chip,
  EmptyState,
  IconButton,
  Input,
  PhotoCard,
  Sheet,
  Skeleton,
  Text,
  useTheme,
  useToast,
  type Palette,
} from '@/components/ui';
import { strings } from '@/lib/strings';

const t = strings.devUi;
const noop = () => undefined;

// Dev-only sample photo (free, no key). Real screens use resized R2/CDN URLs.
const SAMPLE_PHOTO = 'https://picsum.photos/seed/wanderlog-algarve/800/1000';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-4">
      <Text variant="label" tone="muted" className="uppercase tracking-widest">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Swatches() {
  const { colors } = useTheme();
  return (
    <View className="flex-row flex-wrap gap-3">
      {(Object.keys(colors) as (keyof Palette)[]).map((name) => (
        <View key={name} className="w-[72px] gap-1">
          <View
            className="h-12 rounded-md border border-line"
            style={{ backgroundColor: colors[name] }}
          />
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {name}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Living style guide at /dev/ui. Switch system dark mode to check both themes. */
export function UiGalleryScreen() {
  const toast = useToast();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedChip, setSelectedChip] = useState<string>(t.chipHiking);
  const [liked, setLiked] = useState(false);

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <ScrollView contentContainerClassName="w-full max-w-[520px] gap-10 self-center px-5 pb-16 pt-6">
        <View className="gap-1">
          <Text variant="display">{t.title}</Text>
          <Text tone="muted">{t.subtitle}</Text>
        </View>

        <Section title={t.colors}>
          <Swatches />
        </Section>

        <Section title={t.typography}>
          <Text variant="display">{t.sampleDisplay}</Text>
          <Text variant="title">{t.sampleTitle}</Text>
          <Text variant="heading">{t.sampleHeading}</Text>
          <Text>{t.sampleBody}</Text>
          <Text variant="bodyStrong">{t.sampleBody}</Text>
          <Text variant="label">{t.sampleCaption}</Text>
          <Text variant="caption" tone="muted">
            {t.sampleCaption}
          </Text>
        </Section>

        <Section title={t.buttons}>
          <Button label={t.primary} icon="add" onPress={noop} />
          <Button label={t.primary} size="lg" fullWidth onPress={noop} />
          <Button label={t.secondary} variant="secondary" icon="create-outline" onPress={noop} />
          <Button label={t.ghost} variant="ghost" onPress={noop} />
          <Button label={t.loadingButton} loading onPress={noop} />
          <Button label={t.disabled} disabled onPress={noop} />
        </Section>

        <Section title={t.iconButtons}>
          <View className="flex-row gap-6">
            <IconButton
              icon="share-outline"
              accessibilityLabel={t.iconShare}
              label={t.iconShare}
              onPress={noop}
            />
            <IconButton
              icon={liked ? 'heart' : 'heart-outline'}
              accessibilityLabel={t.iconLike}
              label={t.iconLike}
              selected={liked}
              onPress={() => setLiked((value) => !value)}
            />
            <IconButton icon="add" variant="filled" accessibilityLabel={t.primary} onPress={noop} />
            <IconButton
              icon="ellipsis-horizontal"
              variant="plain"
              accessibilityLabel={t.iconMore}
              onPress={noop}
            />
          </View>
        </Section>

        <Section title={t.chips}>
          <View className="flex-row flex-wrap gap-2">
            {[
              { label: t.chipHiking, icon: 'walk-outline' as const },
              { label: t.chipFood, icon: 'restaurant-outline' as const },
              { label: t.chipCity, icon: 'business-outline' as const },
            ].map((chip) => (
              <Chip
                key={chip.label}
                label={chip.label}
                icon={chip.icon}
                selected={selectedChip === chip.label}
                onPress={() => setSelectedChip(chip.label)}
              />
            ))}
          </View>
        </Section>

        <Section title={t.inputs}>
          <Input
            label={t.inputLabel}
            placeholder={t.inputPlaceholder}
            hint={t.inputHint}
            icon="map-outline"
          />
          <Input
            label={t.inputErrorLabel}
            defaultValue="pranali@"
            error={t.inputError}
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </Section>

        <Section title={t.avatars}>
          <View className="flex-row items-center gap-4">
            <Avatar name="Pranali More" size="sm" />
            <Avatar name="Tejas Nikam" />
            <Avatar name="Ana María López" size="lg" />
          </View>
        </Section>

        <Section title={t.cards}>
          <Card onPress={noop} accessibilityLabel={t.cardTitle}>
            <Text variant="heading">{t.cardTitle}</Text>
            <Text tone="muted" className="mt-1">
              {t.cardBody}
            </Text>
          </Card>
          <PhotoCard
            source={SAMPLE_PHOTO}
            title={t.photoTitle}
            subtitle={t.photoSubtitle}
            onPress={noop}
          />
        </Section>

        <Section title={t.emptyState}>
          <Card>
            <EmptyState
              icon="earth-outline"
              title={t.emptyTitle}
              message={t.emptyMessage}
              actionLabel={t.emptyAction}
              onAction={noop}
            />
          </Card>
        </Section>

        <Section title={t.skeleton}>
          <View className="flex-row items-center gap-3" accessibilityLabel={strings.ui.loading}>
            <Skeleton width={44} height={44} radius={22} />
            <View className="flex-1 gap-2">
              <Skeleton width="70%" />
              <Skeleton width="45%" height={12} />
            </View>
          </View>
          <Skeleton height={180} radius={16} />
        </Section>

        <Section title={t.overlays}>
          <Button label={t.openSheet} variant="secondary" onPress={() => setSheetOpen(true)} />
          <View className="flex-row flex-wrap gap-2">
            <Button
              label={t.toastInfo}
              variant="ghost"
              onPress={() => toast.show({ message: t.toastInfoMessage })}
            />
            <Button
              label={t.toastSuccess}
              variant="ghost"
              onPress={() => toast.show({ message: t.toastSuccessMessage, type: 'success' })}
            />
            <Button
              label={t.toastError}
              variant="ghost"
              onPress={() => toast.show({ message: t.toastErrorMessage, type: 'error' })}
            />
          </View>
        </Section>
      </ScrollView>

      <Sheet visible={sheetOpen} onClose={() => setSheetOpen(false)} title={t.sheetTitle}>
        <Text tone="muted" className="mb-5">
          {t.sheetBody}
        </Text>
        <Button label={strings.ui.sheetClose} fullWidth onPress={() => setSheetOpen(false)} />
      </Sheet>
    </SafeAreaView>
  );
}
