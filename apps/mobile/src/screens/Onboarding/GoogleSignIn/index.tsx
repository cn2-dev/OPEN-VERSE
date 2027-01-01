import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import uiStore from '@/store/UIStore';
import googleAuth, { GOOGLE_MANAGE_ACCOUNT_URL, GoogleAuthError } from '@/utils/google/auth';
import SafeView from '@/components/SafeView';
import { useNavigation, NavigationProp } from '@react-navigation/native';
import { PATHS } from '@/utils/paths';
import GoogleG from '@/assets/google-g.svg';
import { openverseAgentService } from '@/hermes/agent-service';
import { openverseModelDownload } from '@/hermes/model-download';
import { ONBOARDING_GATE_KEY } from '@/hooks/useOnboardingHook';

/** The user closed the browser - never shown. A Cancel on Google's consent screen (`denied`) is surfaced cleanly. */
const SILENT_ERRORS = ['cancelled'];

/**
 * First sign-in disclosure: OPEN-VERSE signs the user in with their Google account and uses it to
 * identify their profile and sync sessions across devices. Resolves false when the user backs out.
 */
async function confirmSignIn(t: (key: string) => string): Promise<boolean> {
  const seen = await uiStore.getFromStorage('google_signin_notice_seen', false);
  if (seen) return true;
  return new Promise(resolve => {
    Alert.alert(
      t('onboarding.google_signin.notice_title'),
      t('onboarding.google_signin.notice_body'),
      [
        { text: t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
        {
          text: t('onboarding.google_signin.notice_confirm'),
          onPress: async () => {
            await uiStore.setToStorage('google_signin_notice_seen', true);
            resolve(true);
          },
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/**
 * Google Sign-In screen - full screen OPEN-VERSE branded sign-in using Google OAuth 2.0 + PKCE.
 * After successful sign-in, navigates to Home/WorkspaceChat.
 */
export default function GoogleSignInScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<any>>();
  const [account, setAccount] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    googleAuth.getAccount().then(found => setAccount(found ? found.email : null));
  }, []);

  const finishOnboarding = async () => {
    await uiStore.setToStorage(ONBOARDING_GATE_KEY, true);
    await uiStore.setToStorage('onboarding_welcome_completed', true);
    await uiStore.setToStorage('onboarding_google_signin_completed', true);
    await uiStore.setToStorage('onboarding_completed', true);
    await uiStore.setToStorage('onboarding_data_handling_completed', true);
    uiStore.emitter.emit(uiStore.globalEvents.ONBOARDING_COMPLETED);

    // After successful Google sign-in, download the GGUF model and start the
    // embedded OPEN-VERSE local agent (CPython + llama.cpp) if available.
    try {
      const modelPath = await openverseModelDownload.download(
        'llama-3.2-3b-instruct.Q4_K_M.gguf',
        () => {
          setBusy(true);
        },
      );
      await openverseAgentService.initializeAfterSignIn(modelPath);
    } catch {
      // Local agent start failure must not block sign-in completion.
      // The app still works as a remote companion to desktop.
    }

    navigation.reset({
      index: 0,
      routes: [{ name: PATHS.home }],
    });
  };

  const signIn = async () => {
    setError(null);
    if (!(await confirmSignIn(t))) return;
    setBusy(true);
    try {
      const { email } = await googleAuth.signIn();
      setAccount(email);
      await finishOnboarding();
    } catch (e: any) {
      const code = e instanceof GoogleAuthError ? e.code : null;
      if (code && SILENT_ERRORS.includes(code)) return;
      if (code === 'denied') setError(t('onboarding.google_signin.sign_in_denied'));
      else setError(t('onboarding.google_signin.sign_in_failed', { error: e?.message ?? String(e) }));
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    setBusy(true);
    try {
      await googleAuth.signOut();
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
          <View style={styles.brandBlock} testID="google-sign-in-brand">
            <Image
              source={require('@/assets/openverse-infinity-icon.png')}
              style={styles.brandMark}
              resizeMode="contain"
            />
            <Text style={styles.brandWordmark}>
              OPEN-<Text style={styles.brandAccent}>VERSE</Text>
            </Text>
          </View>
          <View style={styles.signInHeader}>
            <Text style={styles.signInTitle}>{t('onboarding.google_signin.title')}</Text>
            <Text style={styles.signInSubtitle}>
              {t('onboarding.google_signin.subtitle')}
            </Text>
          </View>
          <TouchableOpacity
            disabled={busy}
            onPress={signIn}
            accessibilityRole="button"
            style={styles.signInButton}
            activeOpacity={0.85}
          >
            {busy
              ? <ActivityIndicator size="small" color="#0E0F0F" />
              : <GoogleG width={20} height={20} />}
            <Text style={styles.signInButtonText}>{t('onboarding.google_signin.continue')}</Text>
          </TouchableOpacity>
          <Text style={styles.signInHint}>{t('onboarding.google_signin.hint')}</Text>
          {!!error && <Text style={styles.signInError}>{error}</Text>}
        </View>
      </SafeView>
    );
  }

  return (
    <SafeView scrollable={false} containerClassNames="flex-1 bg-[#060a14]" safeAreaStyle={{ backgroundColor: '#060a14' }}>
      <View style={styles.signedInContainer}>
        <View style={{ gap: 4, alignItems: 'center', marginBottom: 24 }}>
          <Text style={styles.signedInEmail} numberOfLines={1}>
            {t('onboarding.google_signin.signed_in_as', { email: account || t('onboarding.google_signin.your_account') })}
          </Text>
          <Text style={styles.syncActiveText}>{t('onboarding.google_signin.sync_active')}</Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            finishOnboarding().catch(() => undefined);
          }}
          disabled={busy}
          accessibilityRole="button"
          style={styles.continueButton}
          activeOpacity={0.85}
        >
          <Text style={styles.continueButtonText}>{t('common.continue', { defaultValue: 'Continue' })}</Text>
        </TouchableOpacity>
        <View style={styles.signedInActions}>
          <TouchableOpacity onPress={() => Linking.openURL(GOOGLE_MANAGE_ACCOUNT_URL)} hitSlop={8}>
            <Text style={styles.manageAccountText}>{t('onboarding.google_signin.manage_account')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={signOut} disabled={busy} hitSlop={8}>
            <Text style={styles.signOutText}>{t('onboarding.google_signin.sign_out')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeView>
  );
}

// StyleSheet.create, not a bare object: without it `fontWeight`/`textAlign`
// widen to `string` and every `style={styles.*}` below fails to type-check.
const styles = StyleSheet.create({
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
  brandBlock: {
    alignItems: 'center',
    marginBottom: 12,
  },
  brandMark: {
    width: 190,
    height: 130,
  },
  brandWordmark: {
    color: '#FAFAFA',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 3,
    marginTop: -8,
  },
  brandAccent: {
    color: '#EF4444',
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
    marginBottom: 24,
    paddingHorizontal: 16,
  },
  signInButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    width: '100%',
    maxWidth: 300,
    alignSelf: 'center',
  },
  signInButtonText: {
    color: '#0E0F0F',
    fontSize: 16,
    fontWeight: '600',
  },
  signInHint: {
    color: '#9F9FA0',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 14,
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
  signedInEmail: {
    color: '#FAFAFA',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  syncActiveText: {
    color: '#9F9FA0',
    fontSize: 14,
    textAlign: 'center',
  },
  continueButton: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    width: '100%',
    maxWidth: 280,
    marginBottom: 18,
  },
  continueButtonText: {
    color: '#0E0F0F',
    fontSize: 15,
    fontWeight: '600',
  },
  signedInActions: {
    flexDirection: 'row',
    gap: 24,
  },
  manageAccountText: {
    color: '#7cd4fd',
    fontSize: 14,
    fontWeight: '600',
  },
  signOutText: {
    color: '#f87171',
    fontSize: 14,
    fontWeight: '600',
  },
});
