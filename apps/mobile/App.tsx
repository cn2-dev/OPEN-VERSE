import * as React from 'react';
import { observer } from 'mobx-react';
import { NavigationContainer } from '@react-navigation/native';
import { ActivityIndicator, Provider as PaperProvider } from 'react-native-paper';
import { StatusBar } from 'react-native';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  gestureHandlerRootHOC,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import useTheme from '@/hooks/useTheme';
import { rootStyles } from '@/utils/theme';
import WorkspaceDrawer from '@/components/WorkspaceDrawer';
import { PATHS } from './src/utils/paths';
import Screens from '@/screens';
import GoogleSignInScreen from '@/screens/Onboarding/GoogleSignIn';
import './global.css';
import { Suspense } from 'react';
import SafeView from '@/components/SafeView';
import useInitialRoute from '@/hooks/useInitialRoute';
import './src/utils/polyfills';
import { BottomSheetProvider } from '@/contexts/BottomSheetContext';
import { LLMPreferenceProvider } from '@/contexts/LLMPreferenceContext';
import { useEnablePushNotifications, useNotificationTapNavigation } from '@/utils/PushNotifications';
import { navigationRef, flushPendingNavigation } from '@/utils/navigationRef';
import { useOnboardingCompleted } from '@/hooks/useOnboardingHook';
import { purgeOrphanedFiles } from '@/utils/fs/cleanup';
import { useScheduledJobsTicker } from '@/utils/ScheduledJobs/scheduler';
import { useSharedContentNavigation } from '@/utils/SharedContent';
import { useDeepLinkNavigation } from '@/utils/DeepLinks';
import HighlightsHost from '@/components/Highlights/HighlightsHost';
import ErrorBoundary, { RootErrorFallback } from '@/components/ErrorBoundary';
import { hydrateLanguage } from '@/i18n';
import { checkForOpenVerseUpdate } from '@/services/openVerseUpdater';
import { ThemeProvider } from '@/shared/theme-context';

const Drawer = createDrawerNavigator();
const AppContent = observer(() => {
  useEnablePushNotifications();
  useNotificationTapNavigation();
  useSharedContentNavigation();
  useDeepLinkNavigation();
  useScheduledJobsTicker();
  const theme = useTheme();
  const styles = rootStyles(theme);
  const { initialRoute, isLoading } = useInitialRoute();
  const { onboardingCompleted, loadingOnboardingCompleted } = useOnboardingCompleted();
  const [languageReady, setLanguageReady] = React.useState(false);
  React.useEffect(() => { hydrateLanguage().finally(() => setLanguageReady(true)); }, []);
  React.useEffect(() => { purgeOrphanedFiles(); }, []);
  React.useEffect(() => {
    const timer = setTimeout(() => { void checkForOpenVerseUpdate(); }, 8000);
    return () => clearTimeout(timer);
  }, []);
  const [recoveredFromError, setRecoveredFromError] = React.useState(false);
  const drawerInitialRoute =
    onboardingCompleted &&
    (recoveredFromError || Object.values(PATHS.onboarding).includes(initialRoute.path))
      ? PATHS.home
      : initialRoute.path;

  if (isLoading || loadingOnboardingCompleted || !languageReady)
    return (
      <SafeAreaProvider>
        <SafeView
          scrollable={false}
          containerClassNames="flex h-[100vh] justify-center items-center">
          <ActivityIndicator
            size="large"
            animating={true}
            color={theme.colors.openverse.text.primary}
          />
        </SafeView>
      </SafeAreaProvider>
    );

  return (
    <BottomSheetProvider>
      <Suspense fallback={<ActivityIndicator />}>
        <GestureHandlerRootView style={styles.root}>
          <SafeAreaProvider>
            <StatusBar barStyle='default' backgroundColor="transparent" translucent />
            <ErrorBoundary
              name="root"
              fallback={(props) => <RootErrorFallback {...props} />}
              onReset={() => setRecoveredFromError(true)}>
              <PaperProvider theme={theme}>
                <LLMPreferenceProvider>
                  <BottomSheetModalProvider>
                    <NavigationContainer ref={navigationRef} onReady={flushPendingNavigation}>
                      <WorkspaceDrawer initialRouteName={drawerInitialRoute}>
                        {!onboardingCompleted && (
                          <>
                            <Drawer.Screen
                              name={PATHS.onboarding.welcome}
                              component={gestureHandlerRootHOC(
                                Screens.OnboardingWelcome,
                              )}
                              options={{
                                headerShown: false,
                                swipeEnabled: false,
                              }}
                            />
                            <Drawer.Screen
                              name={PATHS.google_sign_in}
                              component={gestureHandlerRootHOC(GoogleSignInScreen)}
                              options={{
                                headerShown: false,
                                swipeEnabled: false,
                              }}
                            />
                          </>
                        )}
                        <Drawer.Screen
                          name={PATHS.home}
                          component={gestureHandlerRootHOC(Screens.Home)}
                          options={{ headerShown: false }}
                        />
                        <Drawer.Screen
                          name={PATHS.tasks}
                          component={gestureHandlerRootHOC(Screens.Tasks)}
                          options={{ headerShown: false }}
                        />
                        <Drawer.Screen
                          name={PATHS.workspace_chat}
                          component={gestureHandlerRootHOC(
                            Screens.WorkspaceChat,
                          )}
                          options={{ headerShown: false }}
                          initialParams={initialRoute.params}
                        />
                        <Drawer.Screen
                          name={PATHS.workspace_settings}
                          component={gestureHandlerRootHOC(
                            Screens.WorkspaceSettings,
                          )}
                          options={{ headerShown: false }}
                          initialParams={initialRoute.params}
                        />
                        <Drawer.Screen
                          name={PATHS.user_settings}
                          component={gestureHandlerRootHOC(
                            Screens.UserSettings,
                          )}
                          options={{ headerShown: false }}
                        />
                        <Drawer.Screen
                          name={PATHS.scheduled_jobs}
                          component={gestureHandlerRootHOC(
                            Screens.ScheduledJobs,
                          )}
                          options={{ headerShown: false }}
                        />
                        <Drawer.Screen
                          name={PATHS.developer.home}
                          component={gestureHandlerRootHOC(
                            Screens.DevToolsMenu,
                          )}
                          options={{ headerShown: false }}
                        />
                      </WorkspaceDrawer>
                    </NavigationContainer>
                    <HighlightsHost />
                  </BottomSheetModalProvider>
                </LLMPreferenceProvider>
              </PaperProvider>
            </ErrorBoundary>
          </SafeAreaProvider>
        </GestureHandlerRootView>
      </Suspense>
    </BottomSheetProvider>
  );
});

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}
