import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { ArrowsClockwise, Info, Download } from 'phosphor-react-native';
import SafeView from '@/components/SafeView';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import DeviceInfo from 'react-native-device-info';
import { checkForOpenVerseUpdate } from '@/services/openVerseUpdater';
import { showToast } from '@/utils/Notification';

/**
 * OPEN-VERSE v2.0.6 — Settings > About.
 *
 * Shows the app version and wires the in-app update checker to the
 * cn2-dev/open-verse-releases release manifest (latest.json on
 * open-verse.go-live.me, served from the cn2-dev/open-verse-releases repo).
 */
export default function AboutSettings({ goToPage }: { goToPage: (page: string) => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [checking, setChecking] = useState(false);

  const handleCheckUpdate = useCallback(async () => {
    setChecking(true);
    try {
      await checkForOpenVerseUpdate();
      showToast('Checked for updates');
    } catch {
      showToast('Could not check for updates');
    } finally {
      setChecking(false);
    }
  }, []);

  return (
    <SafeView
      scrollable={false}
      safeAreaClassNames="pt-[21px]"
      containerClassNames="flex flex-col flex-1"
      safeAreaStyle={{ backgroundColor: '#060a14' }}>
      <View className="flex flex-row items-center justify-between px-4 py-3 border-b border-[#1B2744]">
        <TouchableOpacity
          onPress={() => goToPage('main')}
          className="flex flex-row items-center gap-2"
        >
          <Info size={24} color="#FFF" />
          <Text className="text-white text-base font-medium">{t('settings.version.about')}</Text>
        </TouchableOpacity>
      </View>

      <View className="flex-1 px-4 py-4">
        <View className="flex flex-col items-center gap-3 py-8">
          <View className="w-16 h-16 rounded-full bg-[#0B1121]/50 flex items-center justify-center border border-[#1B2744]/50">
            <Download size={32} color="#38BDF8" />
          </View>
          <Text className="text-lg font-bold text-white">OPEN-VERSE</Text>
          <Text className="text-sm text-[#94A3B8]">Version {DeviceInfo.getVersion()}</Text>
          <Text className="text-xs text-[#5B6B8C]">Build {DeviceInfo.getBuildNumber()}</Text>
        </View>

        <View className="flex flex-col gap-3">
          <TouchableOpacity
            onPress={handleCheckUpdate}
            disabled={checking}
            activeOpacity={0.7}
            className="flex flex-row items-center justify-between px-3 py-3 rounded-xl border border-[#1B2744] bg-[#0B1121]/40">
            <View className="flex flex-row items-center gap-3">
              {checking ? (
                <ActivityIndicator size="small" color="#38BDF8" />
              ) : (
                <ArrowsClockwise size={20} color="#38BDF8" />
              )}
              <Text className="text-white text-sm">
                {checking ? t('settings.updates.checking') : 'Check for updates'}
              </Text>
            </View>
          </TouchableOpacity>

          <View className="px-3 py-3 rounded-xl border border-[#1B2744]/50 bg-[#0B1121]/30">
            <Text className="text-xs text-[#5B6B8C]">
              Updates are published to cn2-dev/open-verse-releases. When a newer
              build is available you will be prompted to download it.
            </Text>
          </View>
        </View>
      </View>
    </SafeView>
  );
}
