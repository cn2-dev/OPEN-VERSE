import React, { useCallback, useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { User, CheckCircle, Plug } from 'phosphor-react-native';
import SafeView from '@/components/SafeView';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

function cls(...classes: (string | boolean | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

/**
 * OPEN-VERSE v2.0.6 — Settings > Account & Devices.
 *
 * Lists the devices signed in to the same Google account (silent device
 * registry). Zero QR codes, zero pairing, zero "companion" UI — this is the
 * account-scoped device list only.
 *
 * The live device list is fed by the Account Sync service once it is wired to
 * the mobile bridge; this renders the empty state until then.
 */
export default function AccountDevicesSettings({ goToPage }: { goToPage: (page: string) => void }) {
  const { t } = useTranslation();
  const [devices, setDevices] = useState<Array<{
    device_id: string; device_name: string; platform: string;
    app_version: string; status: string; current?: boolean;
  }>>([]);

  const refresh = useCallback(() => {
    // Placeholder: the Account Sync bridge populates this list. Until then the
    // empty state is shown.
    setDevices([]);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const deviceRows = devices.map(device => (
    <TouchableOpacity
      key={device.device_id}
      className="flex flex-row items-center justify-between px-3 py-3 rounded-xl border border-[#1B2744]/50 bg-[#0B1121]/40"
    >
      <View className="flex flex-row items-center gap-3 flex-1">
        <View className="w-8 h-8 rounded-full flex items-center justify-center"
          style={{ backgroundColor: device.status === 'online' ? '#22C55E' : '#5B6B8C' }}>
          <CheckCircle size={14} color="#FFF" />
        </View>
        <View className="flex-1 min-w-0">
          <Text className="text-sm text-white truncate">{device.device_name}</Text>
          <Text className="text-xs text-[#5B6B8C]">{device.platform} • {device.app_version}</Text>
        </View>
        {device.current && (
          <Text className="text-[10px] text-[#38BDF8] font-medium bg-[#38BDF8]/10 px-2 py-0.5 rounded">
            This device
          </Text>
        )}
      </View>
      <Text className={cls(device.status === 'online' ? 'text-[#22C55E]' : 'text-[#94A3B8]', 'text-xs font-medium')}>
        {device.status === 'online' ? 'Online' : 'Offline'}
      </Text>
    </TouchableOpacity>
  ));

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
          <User size={24} color="#FFF" />
          <Text className="text-white text-base font-medium">{t('settings.tasks.account_devices')}</Text>
        </TouchableOpacity>
      </View>

      <View className="flex-1 px-4 py-4">
        <View className="flex-1 items-center justify-center py-4">
          <Plug size={40} color="#5B6B8C" />
          <Text className="mt-3 text-sm text-[#5B6B8C]">
            {t('settings.tasks.no_devices')}
          </Text>
        </View>
      </View>
    </SafeView>
  );
}
