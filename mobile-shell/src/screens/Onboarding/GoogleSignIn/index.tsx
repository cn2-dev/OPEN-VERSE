import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import uiStore from '@/store/UIStore';
import chatgptAuth, { CHATGPT_MANAGE_USAGE_URL, ChatGPTAuthError } from '@/utils/chatgpt/auth';
import SafeView from '@/components/SafeView';
import { useNavigation } from '@react-navigation/native';
import { PATHS } from '@/utils/paths';

/** The user closed the browser - never shown. A Cancel on OpenAI's consent screen (`denied`) is, since an
 * ineligible plan leaves Cancel as the only way out of that screen. */
const SILENT_ERRORS = ['cancelled'];

/**
 * First sign-in disclosure required by the Sign in with ChatGPT UI guidelines: requests use the plan and
 * usage is managed in ChatGPT's settings. Resolves false when the user backs out.
 */
async function confirmPlanUsage(t: (key: string) => string): Promise<boolean> {
  const seen = await uiStore.getFromStorage('chatgpt_plan_notice_seen', false);
  if (seen) return true;
  return new Promise(resolve => {
    Alert.alert(
      t('providers.chatgpt.notice_title'),
      t('providers.chatgpt.notice_body'),
      [
        { text: t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
        {
          text: t('providers.chatgpt.notice_confirm'),
          onPress: async () => {
            await uiStore.setToStorage('chatgpt_plan_notice_seen', true);
            resolve(true);
          },
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/**
 * Google Sign-In screen - full screen OPEN-VERSE branded sign-in.
 * After successful sign-in, navigates to Home/WorkspaceChat.
 */
export default function GoogleSignInScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const [account, setAccount] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    chatgptAuth.getAccount().then(found => setAccount(found ? found.email : null));
  }, []);

  const signIn = async () => {
    setError(null);
    if (!(await confirmPlanUsage(t))) return;
    setBusy(true);
    try {
      const { email } = await chatgptAuth.signIn();
      setAccount(email);
      // Mark onboarding complete and go to home
      await uiStore.setToStorage('onboarding_welcome_completed', true);
      await uiStore.setToStorage('onboarding_google_signin_completed', true);
      await uiStore.setToStorage('onboarding_completed', true);
      uiStore.emitter.emit(uiStore.globalEvents.ONBOARDING_COMPLETED);
      navigation.reset({
        index: 0,
        routes: [{ name: PATHS.home }],
      });
    } catch (e: any) {
      const code = e instanceof ChatGPTAuthError ? e.code : null;
      if (code && SILENT_ERRORS.includes(code)) return;
      if (code === 'plan_usage_not_granted') setError(t('providers.chatgpt.plan_usage_not_granted'));
      else if (code === 'not_eligible') setError(t('providers.chatgpt.errors.not_eligible'));
      else if (code === 'denied') setError(t('providers.chatgpt.denied'));
      else setError(t('providers.chatgpt.sign_in_failed', { error: e?.message ?? String(e) }));
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    setBusy(true);
    try {
      await chatgptAuth.signOut();
      setAccount(null);
    } finally {
      setBusy(false);
    }
  };

  if (account === undefined) {
    return (
      <SafeView scrollable={false} containerClassNames="flex-1 bg-[#060a14]" safeAreaStyle={{ backgroundColor: '#060a14' }}>
        <View style={styles.container}>
          <ActivityIndicator size="large" color="#2563EB" />
        </View>
      </SafeView>
    );
  }

  if (!account) {
    return (
      <SafeView scrollable={false} containerClassNames="flex-1 bg-[#060a14]" safeAreaStyle={{ backgroundColor: '#060a14' }}>
        <View style={styles.signInContainer}>
          <View style={styles.signInHeader}>
            <Text style={styles.signInTitle}>Sign in to OPEN-VERSE</Text>
            <Text style={styles.signInSubtitle}>
              Sign in with your Google account to sync sessions, memory, and context across all your devices.
            </Text>
          </View>
          <TouchableOpacity
            disabled={busy}
            onPress={signIn}
            accessibilityRole="button"
            style={styles.signInButton}
            activeOpacity={0.8}
          >
            {busy
              ? <ActivityIndicator size="small" color="#0E0F0F" />
              : <Image source={require('@/assets/llmprovider/openai.png')} style={{ width: 22, height: 22 }} resizeMode="contain" />}
            <Text className="text-[#0E0F0F] text-base font-semibold">{t('providers.chatgpt.continue')}</Text>
          </TouchableOpacity>
          <Text style={styles.signInHint}>{t('providers.chatgpt.plan_hint')}</Text>
          <Text style={styles.signInNote}>{t('providers.chatgpt.experimental_note')}</Text>
          {!!error && <Text style={styles.signInError}>{error}</Text>}
        </View>
      </SafeView>
    );
  }

  return (
    <SafeView scrollable={false} containerClassNames="flex-1 bg-[#060a14]" safeAreaStyle={{ backgroundColor: '#060a14' }}>
      <View style={styles.signedInContainer}>
        <View style={{ gap: 2 }}>
          <Text className="text-white text-base font-semibold" numberOfLines={1}>
            {t('providers.chatgpt.signed_in_as', { email: account || t('providers.chatgpt.your_account') })}
          </Text>
          <Text className="text-[#9F9FA0] text-sm">{t('providers.chatgpt.using_plan')}</Text>
        </View>
        <View className="flex flex-row" style={{ gap: 20 }}>
          <TouchableOpacity onPress={() => Linking.openURL(CHATGPT_MANAGE_USAGE_URL)} hitSlop={8}>
            <Text className="text-[#7cd4fd] text-sm font-semibold">{t('providers.chatgpt.manage_usage')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={signOut} disabled={busy} hitSlop={8}>
            <Text className="text-[#f87171] text-sm font-semibold">{t('providers.chatgpt.sign_out')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeView>
  );
}

const styles = {
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  signInContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  signInHeader: {
    alignItems: 'center',
    marginBottom: 32,
  },
  signInTitle: {
    color: '#FAFAFA',
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
  },
  signInSubtitle: {
    color: '#A1A1AA',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 32,
    paddingHorizontal: 16,
  },
  signInButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#2563EB',
    borderRightColor: '#EF4444',
    backgroundColor: 'rgba(9, 13, 24, 0.9)',
    width: '100%',
    maxWidth: 300,
    alignSelf: 'center',
  },
  signInHint: {
    color: '#9F9FA0',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 12,
  },
  signInNote: {
    color: '#F59E0B',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  signInError: {
    color: '#f87171',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 12,
  },
  signedInContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
};
