import React, { useCallback, useEffect, useState } from 'react';
import { View, TouchableOpacity, Text, ActivityIndicator, RefreshControl, Image } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  DrawerContentScrollView,
} from '@react-navigation/drawer';
import { Bell, ChatCircle, Clock, DownloadSimple, Gear, MagnifyingGlass, Plus, Robot } from 'phosphor-react-native';
import useUnreadScheduledJobRuns from '@/hooks/useUnreadScheduledJobRuns';
import useWorkspaces from '@/hooks/useWorkspaces';
import NewWorkspaceModal, { useNewWorkspaceModal } from '@/components/NewWorkspaceModal';
import SafeView from '@/components/SafeView';
import { useDrawerStatus } from '@react-navigation/drawer';
import { BOTTOM_SHEET_NAMES, useBottomSheet } from '@/contexts/BottomSheetContext';
import { PATHS } from '@/utils/paths';
import uiStore from '@/store/UIStore';
import googleAuth, { type GoogleAccount } from '@/utils/google/auth';
import { probeOpenVerseUpdate, promptOpenVerseUpdate, type OpenVerseUpdateInfo } from '@/services/openVerseUpdater';
import { useTranslation } from 'react-i18next';

/**
 * OPEN-VERSE drawer — the mobile mirror of the desktop portal rail.
 *
 * Header brand + new chat, labeled nav rows (Chats, Routines, Account &
 * Devices), an Agents list built from the real workspaces, recent threads,
 * and a sticky foot: Notifications and Settings as labeled rows, then the
 * signed-in Google account Gemini-style (avatar, name, email, gear at the
 * right). An available app update shows as its own row above the foot.
 * Every label goes through i18n — the tasks strings live under
 * `settings.tasks` in every locale bundle, so the keys must say so.
 */
export default function SidebarContent({ navigation }: { navigation: any }) {
  const { t } = useTranslation();
  const drawerStatus = useDrawerStatus();
  const { presentSheet, dismissAllSheets } = useBottomSheet();
  const { showNewWorkspaceModal, openNewWorkspaceModal, closeNewWorkspaceModal } = useNewWorkspaceModal();
  const [refreshing, setRefreshing] = useState(false);
  const unseenJobRuns = useUnreadScheduledJobRuns();
  const { loadingWorkspaces, workspaces, activeWorkspaceSlug, fetchWorkspaces } = useWorkspaces(true);
  const [account, setAccount] = useState<GoogleAccount | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [update, setUpdate] = useState<OpenVerseUpdateInfo | null>(null);

  const resetTo = useCallback((name: string, params?: Record<string, unknown>) => {
    uiStore.emitter.emit(uiStore.globalEvents.REDIRECT, { path: name, params });
    navigation.reset({
      index: 0,
      // @ts-ignore
      routes: [{ name, params }],
    });
    navigation.closeDrawer?.();
  }, [navigation]);

  const goToScheduledJobs = useCallback(() => resetTo(PATHS.scheduled_jobs), [resetTo]);
  const goToUserSettings = useCallback(() => resetTo(PATHS.user_settings), [resetTo]);
  const goToHome = useCallback(() => resetTo(PATHS.home), [resetTo]);
  const goToChat = useCallback(() => resetTo(PATHS.workspace_chat), [resetTo]);
  const goToSignIn = useCallback(() => resetTo(PATHS.google_sign_in), [resetTo]);

  const goToWorkspace = useCallback((wsSlug: string, threadSlug?: string) => {
    resetTo(PATHS.workspace_chat, { wsSlug, threadSlug });
  }, [resetTo]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await fetchWorkspaces(true);
    } finally {
      setRefreshing(false);
    }
  }, [fetchWorkspaces]);

  // The signed-in Google person, refreshed whenever the drawer opens: the
  // foot shows the REAL name/email/avatar Google returned, never a placeholder.
  useEffect(() => {
    if (drawerStatus !== 'open') return;
    let cancelled = false;
    googleAuth.getAccount()
      .then(found => { if (!cancelled) { setAccount(found); setAvatarFailed(false); } })
      .catch(() => undefined);
    probeOpenVerseUpdate()
      .then(info => { if (!cancelled) setUpdate(info); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [drawerStatus]);

  useEffect(() => {
    if (drawerStatus === 'open') return dismissAllSheets();
    if (drawerStatus === 'closed') return presentSheet(BOTTOM_SHEET_NAMES.PRIMARY_PROMPT_INPUT, true);
  }, [drawerStatus]);

  useEffect(() => {
    uiStore.emitter.addListener(uiStore.globalEvents.REFRESH_WORKSPACES, onRefresh);
    return () => { uiStore.emitter.removeAllListeners(uiStore.globalEvents.REFRESH_WORKSPACES) };
  }, [onRefresh]);

  const recentThreads = (workspaces ?? [])
    .flatMap((ws: any) => (ws.threads ?? []).map((thread: any) => ({
      wsSlug: ws.slug as string,
      threadSlug: thread.slug as string,
      name: (thread.name || thread.slug || '') as string,
    })))
    .filter((entry: { name: string }) => entry.name)
    .slice(0, 5);

  const accountInitials = account
    ? (account.name || account.email || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?'
    : '?';

  return (
    <SafeView applyInsets={false} safeAreaClassNames='bg-[#060a14]' containerClassNames='flex-1 flex flex-col px-2 pt-4' edges={['top', 'bottom']}>
      <GestureHandlerRootView>
        <View className='flex-1 justify-between'>
          {/* Header */}
          <View className='flex flex-row items-center justify-between pt-[20px] w-full p-[16px] border-b border-[#1B2744] shrink-0'>
            <Text className='text-[22px] font-semibold text-white tracking-tight'>OPEN-VERSE</Text>
            <TouchableOpacity
              activeOpacity={0.6}
              onPress={openNewWorkspaceModal}
              accessibilityLabel={t('settings.tasks.new_task')}
              className='w-10 h-10 rounded-full bg-white/5 items-center justify-center'
            >
              <Plus size={22} color='#FF3B4E' />
            </TouchableOpacity>
          </View>

          {/* Navigation */}
          <DrawerContentScrollView
            contentContainerStyle={{
              paddingTop: 16,
              flexDirection: 'column',
              gap: 16,
              paddingStart: 12,
              paddingEnd: 12,
              paddingBottom: 16,
            }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={['#000']}
                tintColor='#FFF'
              />
            }>
            <View className='flex flex-col gap-2'>
              <DrawerItem
                icon={<ChatCircle size={24} color='#94A3B8' />}
                label={t('drawer.chats')}
                onPress={goToChat}
              />
              <DrawerItem
                icon={<MagnifyingGlass size={24} color='#94A3B8' />}
                label={t('settings.tasks.search_tasks')}
                onPress={goToHome}
              />
              <DrawerItem
                icon={<Clock size={24} color='#94A3B8' />}
                label={t('drawer.routines')}
                badge={unseenJobRuns > 0 ? unseenJobRuns : undefined}
                onPress={goToScheduledJobs}
              />
              <DrawerItem
                icon={<Gear size={24} color='#94A3B8' />}
                label={t('settings.tasks.account_devices')}
                onPress={goToUserSettings}
              />
            </View>

            {/* Agents: the real workspaces, desktop-rail style */}
            <View className='mt-2'>
              <View className='flex flex-row items-center gap-2 mb-2 px-1'>
                <Robot size={16} color='#5B6B8C' />
                <Text className='text-xs text-[#5B6B8C] uppercase tracking-wider'>{t('drawer.agents')}</Text>
              </View>
              {loadingWorkspaces ? (
                <ActivityIndicator size="small" color="#94A3B8" className='py-3' />
              ) : (workspaces ?? []).length === 0 ? (
                <Text className='text-sm text-[#94A3B8] px-1 py-2'>{t('settings.tasks.no_tasks')}</Text>
              ) : (
                <View className='flex flex-col gap-1'>
                  {(workspaces ?? []).map((ws: any) => {
                    const active = ws.slug === activeWorkspaceSlug;
                    return (
                      <TouchableOpacity
                        key={ws.slug}
                        activeOpacity={0.7}
                        onPress={() => goToWorkspace(ws.slug, ws.threads?.[0]?.slug)}
                        className={`flex flex-row items-center gap-3 px-3 rounded-xl ${active ? 'bg-white/10' : ''}`}
                        style={{ minHeight: 48 }}
                      >
                        <View className={`w-8 h-8 rounded-full items-center justify-center ${active ? 'bg-[#FF3B4E]/25' : 'bg-white/5'}`}>
                          <Text className={`text-xs font-semibold ${active ? 'text-[#FF3B4E]' : 'text-[#94A3B8]'}`}>
                            {(ws.name || '?').trim().charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <Text className='flex-1 text-[15px] text-white' numberOfLines={1}>{ws.name}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Recent threads */}
            <View className='mt-2'>
              <Text className='text-xs text-[#5B6B8C] uppercase tracking-wider mb-2 px-1'>{t('settings.tasks.recent_tasks')}</Text>
              {recentThreads.length === 0 ? (
                <Text className='text-sm text-[#94A3B8] text-center py-4'>{t('settings.tasks.no_tasks')}</Text>
              ) : (
                <View className='flex flex-col gap-1'>
                  {recentThreads.map((entry: { wsSlug: string; threadSlug: string; name: string }) => (
                    <TouchableOpacity
                      key={`${entry.wsSlug}/${entry.threadSlug}`}
                      activeOpacity={0.7}
                      onPress={() => goToWorkspace(entry.wsSlug, entry.threadSlug)}
                      className='px-3 rounded-xl'
                      style={{ minHeight: 44, justifyContent: 'center' }}
                    >
                      <Text className='text-sm text-white' numberOfLines={1}>{entry.name}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            {/* App update, when the manifest says this build is behind */}
            {update && (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => promptOpenVerseUpdate(update)}
                className='flex flex-row items-center gap-3 px-3 rounded-xl bg-[#FFBA00]/10 border border-[#FFBA00]/30'
                style={{ minHeight: 56 }}
              >
                <DownloadSimple size={24} color='#FFBA00' />
                <View className='flex-1 min-w-0'>
                  <Text className='text-sm font-medium text-white' numberOfLines={1}>
                    {t('drawer.update_available', { version: update.version })}
                  </Text>
                  <Text className='text-xs text-[#FFBA00]/80' numberOfLines={1}>
                    {t('drawer.update_available_subtitle')}
                  </Text>
                </View>
              </TouchableOpacity>
            )}
          </DrawerContentScrollView>

          {/* Sticky foot: labeled Notifications + Settings, then the account */}
          <View className='border-t border-[#1B2744] px-3 pt-3 pb-4 shrink-0'>
            <DrawerItem
              icon={<Bell size={24} color='#94A3B8' />}
              label={t('drawer.notifications')}
              badge={unseenJobRuns > 0 ? unseenJobRuns : undefined}
              onPress={goToScheduledJobs}
            />
            <View className='mt-1'>
              <DrawerItem
                icon={<Gear size={24} color='#94A3B8' />}
                label={t('common.settings')}
                onPress={goToUserSettings}
              />
            </View>

            {/* Gemini-style account card: avatar + name/email left, gear right */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={account ? goToUserSettings : goToSignIn}
              className='flex flex-row items-center gap-3 mt-3 px-3 py-2.5 rounded-2xl bg-white/5 border border-white/5'
              style={{ minHeight: 60 }}
            >
              {account?.picture && !avatarFailed ? (
                <Image
                  source={{ uri: account.picture }}
                  onError={() => setAvatarFailed(true)}
                  style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#FF3B4E33' }}
                />
              ) : (
                <View className='w-10 h-10 rounded-full bg-[#FF3B4E]/20 items-center justify-center'>
                  <Text className='text-sm font-semibold text-[#FF3B4E]'>{accountInitials}</Text>
                </View>
              )}
              <View className='flex-1 min-w-0'>
                <Text className='text-sm font-semibold text-white' numberOfLines={1}>
                  {account ? account.name : 'OPEN-VERSE'}
                </Text>
                <Text className='text-xs text-[#94A3B8]' numberOfLines={1}>
                  {account ? account.email || t('drawer.signed_in_with_google') : t('drawer.sign_in_with_google')}
                </Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.6}
                onPress={account ? goToUserSettings : goToSignIn}
                accessibilityLabel={t('common.settings')}
                className='w-10 h-10 items-center justify-center'
              >
                <Gear size={22} color='#94A3B8' />
              </TouchableOpacity>
            </TouchableOpacity>
          </View>
          <NewWorkspaceModal showing={showNewWorkspaceModal} close={closeNewWorkspaceModal} />
        </View>
      </GestureHandlerRootView>
    </SafeView>
  );
}

function DrawerItem({ icon, label, onPress, badge }: { icon: React.ReactNode, label: string, onPress: () => void, badge?: number }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      className='flex flex-row items-center gap-3 px-3 rounded-xl bg-white/5'
      style={{ minHeight: 52 }}
    >
      {icon}
      <Text className='flex-1 text-[15px] text-white' numberOfLines={1}>{label}</Text>
      {badge !== undefined && badge > 0 && (
        <View className='min-w-5 h-5 px-1.5 rounded-full bg-[#FF3B4E] items-center justify-center'>
          <Text className='text-[11px] font-bold text-white'>{badge > 99 ? '99+' : badge}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}
