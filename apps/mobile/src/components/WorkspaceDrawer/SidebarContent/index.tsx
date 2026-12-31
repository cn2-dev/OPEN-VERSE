import React, { useEffect, useState } from 'react';
import { View, TouchableOpacity, Text, ActivityIndicator, RefreshControl } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  DrawerContentScrollView,
} from '@react-navigation/drawer';
import { Plug, MagnifyingGlass, Gear, User } from 'phosphor-react-native';
import useUnreadScheduledJobRuns from '@/hooks/useUnreadScheduledJobRuns';
import NewWorkspaceModal, { useNewWorkspaceModal } from '@/components/NewWorkspaceModal';
import SafeView from '@/components/SafeView';
import { useDrawerStatus } from '@react-navigation/drawer';
import { BOTTOM_SHEET_NAMES, useBottomSheet } from '@/contexts/BottomSheetContext';
import { PATHS } from '@/utils/paths';
import uiStore from '@/store/UIStore';
import { useTranslation } from 'react-i18next';

/**
 * OPEN-VERSE v2.0.6 — the Hermes Agent drawer sidebar.
 *
 * Left collapsible drawer: `New task`, `Home`, `Search tasks`, `Automations`,
 * recent Tasks list, and a user profile footer (OPEN-VERSE + Google account).
 */
export default function SidebarContent({ navigation }: { navigation: any }) {
  const { t } = useTranslation();
  const drawerStatus = useDrawerStatus();
  const { presentSheet, dismissAllSheets } = useBottomSheet();
  const { showNewWorkspaceModal, openNewWorkspaceModal, closeNewWorkspaceModal } = useNewWorkspaceModal();
  const [refreshing, setRefreshing] = useState(false);
  const unseenJobRuns = useUnreadScheduledJobRuns();

  const goToScheduledJobs = () => {
    uiStore.emitter.emit(uiStore.globalEvents.REDIRECT, {
      path: PATHS.scheduled_jobs,
    });
    navigation.reset({
      index: 0,
      // @ts-ignore
      routes: [{ name: PATHS.scheduled_jobs }],
    });
  }

  const goToUserSettings = () => {
    uiStore.emitter.emit(uiStore.globalEvents.REDIRECT, {
      path: PATHS.user_settings,
    });
    navigation.reset({
      index: 0,
      // @ts-ignore
      routes: [{ name: PATHS.user_settings }],
    });
  }

  const goToHome = () => {
    uiStore.emitter.emit(uiStore.globalEvents.REDIRECT, {
      path: PATHS.home,
    });
    navigation.reset({
      index: 0,
      // @ts-ignore
      routes: [{ name: PATHS.home }],
    });
  }

  const goToWorkspaceChat = () => {
    uiStore.emitter.emit(uiStore.globalEvents.REDIRECT, {
      path: PATHS.workspace_chat,
    });
    navigation.reset({
      index: 0,
      // @ts-ignore
      routes: [{ name: PATHS.workspace_chat }],
    });
  }

  const onRefresh = React.useCallback(async () => {
    setRefreshing(true);
    try {
      // No-op refresh hook kept for drawer pull-to-parity.
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (drawerStatus === 'open') return dismissAllSheets();
    if (drawerStatus === 'closed') return presentSheet(BOTTOM_SHEET_NAMES.PRIMARY_PROMPT_INPUT, true);
  }, [drawerStatus]);

  useEffect(() => {
    uiStore.emitter.addListener(uiStore.globalEvents.REFRESH_WORKSPACES, onRefresh);
    return () => { uiStore.emitter.removeAllListeners(uiStore.globalEvents.REFRESH_WORKSPACES) };
  }, []);

  return (
    <SafeView applyInsets={false} safeAreaClassNames='bg-[#060a14]' containerClassNames='flex-1 flex-col flex px-2 pt-4' edges={['top', 'bottom']}>
      <GestureHandlerRootView>
        <View className='flex-1 justify-between'>
          {/* Header */}
          <View className='flex flex-row items-center justify-between pt-[20px] w-full p-[16px] border-b border-[#1B2744] shrink-0'>
            <Text className='text-2xl font-semibold text-white tracking-tight'>OPEN-VERSE</Text>
            <TouchableOpacity activeOpacity={0.6} onPress={openNewWorkspaceModal} accessibilityLabel={t('tasks.new_task')}>
              <Plug size={30} color='#FF3B4E' />
            </TouchableOpacity>
          </View>

          {/* Navigation */}
          <DrawerContentScrollView
            contentContainerStyle={{
              paddingTop: 21,
              flexDirection: 'column',
              gap: 16,
              paddingStart: 16,
              paddingEnd: 16,
            }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={['#000']}
                tintColor='#FFF'
              />
            }>
            <View className='flex flex-col gap-4'>
              <DrawerItem
                icon={<MagnifyingGlass size={24} color='#94A3B8' />}
                label={t('tasks.search_tasks')}
                onPress={goToHome}
              />
              <DrawerItem
                icon={<Plug size={24} color='#94A3B8' />}
                label={t('tasks.automations')}
                onPress={goToScheduledJobs}
              />
              <DrawerItem
                icon={<Gear size={24} color='#94A3B8' />}
                label={t('tasks.account_devices')}
                onPress={goToUserSettings}
              />
            </View>
            <View className='mt-4'>
              <Text className='text-xs text-[#5B6B8C] uppercase tracking-wider mb-2'>{t('tasks.recent_tasks')}</Text>
              <Text className='text-sm text-[#94A3B8] text-center py-4'>{t('tasks.no_tasks')}</Text>
            </View>
          </DrawerContentScrollView>

          {/* Sticky Bottom: profile + sign out */}
          <View style={{ paddingVertical: 16, paddingHorizontal: 16 }} className='flex flex-row items-center gap-4 border-t border-[#1B2744]'>
            <View className='flex-1 flex flex-row items-center gap-3'>
              <View className='w-8 h-8 rounded-full bg-[#FF3B4E]/20 flex items-center justify-center'>
                <User size={18} color='#FF3B4E' />
              </View>
              <View className='flex-1 min-w-0'>
                <Text className='text-sm font-medium text-white truncate'>{t('tasks.account_devices')}</Text>
                <Text className='text-xs text-[#5B6B8C] truncate'>Signed in with Google</Text>
              </View>
            </View>
            <TouchableOpacity onPress={goToUserSettings} activeOpacity={0.6} className='p-2'>
              <Gear size={24} color='#94A3B8' />
            </TouchableOpacity>
          </View>
          <NewWorkspaceModal showing={showNewWorkspaceModal} close={closeNewWorkspaceModal} />
        </View>
      </GestureHandlerRootView>
    </SafeView>
  );
}

function DrawerItem({ icon, label, onPress }: { icon: React.ReactNode, label: string, onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      className='flex flex-row items-center gap-3 px-3 py-2.5 rounded-lg bg-[#0B1121]/50'
    >
      {icon}
      <Text className='text-sm text-white'>{label}</Text>
    </TouchableOpacity>
  );
}
