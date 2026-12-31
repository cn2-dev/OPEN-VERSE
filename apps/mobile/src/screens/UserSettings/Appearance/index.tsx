import React, { useCallback } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Gear, Moon } from 'phosphor-react-native';
import SafeView from '@/components/SafeView';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useThemeName } from '@/shared/theme-context';
import { BUILTIN_THEME_LIST, type ThemeName } from '@/shared/theme';

function cls(...classes: (string | boolean | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

/**
 * OPEN-VERSE v2.0.6 — Settings > Appearance.
 *
 * Shows ONLY Cosmic (default) and Slate, matching the desktop `ThemeProvider`
 * filter. No Marketplace search, no installed theme list, no user themes.
 */
export default function AppearanceSettings({ goToPage }: { goToPage: (page: string) => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { themeName, setTheme } = useThemeName();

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
          <Gear size={24} color="#FFF" />
          <Text className="text-white text-base font-medium">{t('settings.appearance.title')}</Text>
        </TouchableOpacity>
      </View>

      <View className="flex-1 px-4 py-4">
        <View className="flex flex-col gap-2 mb-6">
          <Text className="text-sm font-semibold text-[#94A3B8] uppercase tracking-wider">
            {t('settings.appearance.theme')}
          </Text>
          <Text className="text-xs text-[#5B6B8C]">
            {t('settings.appearance.theme_description')}
          </Text>
        </View>

        <View className="grid grid-cols-2 gap-3">
          {BUILTIN_THEME_LIST.map(theme => {
            const active = themeName === theme.name;
            return (
              <TouchableOpacity
                key={theme.name}
                onPress={() => setTheme(theme.name as ThemeName)}
                activeOpacity={0.7}
                className={cls(
                  'flex flex-col items-center gap-2 p-3 rounded-xl border',
                  active
                    ? 'border-[#FF3B4E] bg-[#0B1121]/50'
                    : 'border-[#1B2744]/50 bg-transparent',
                )}>
                <View
                  className="w-12 h-8 rounded-lg border border-[#243252]/50"
                  style={{
                    backgroundColor: active ? theme.primary : theme.muted,
                    borderColor: active ? theme.primary : theme.border,
                  }}
                />
                <Text className="text-sm font-medium text-white">{theme.label}</Text>
                <Text className="text-xs text-[#5B6B8C]">{theme.description}</Text>
                {active && <Moon size={18} color="#FF3B4E" />}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </SafeView>
  );
}
