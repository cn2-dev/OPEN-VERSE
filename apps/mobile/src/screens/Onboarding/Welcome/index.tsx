import { View } from "react-native";
import SafeView from "@/components/SafeView";
import { useNavigation } from "@react-navigation/native";
import { PATHS } from "@/utils/paths";
import WelcomeScreen from "@/screens/WelcomeScreen";
import uiStore from "@/store/UIStore";
import React from "react";

export default function OnboardingWelcome() {
  const navigation = useNavigation();

  const handleGetStarted = async () => {
    await uiStore.setToStorage('onboarding_welcome_completed', true);
    navigation.navigate(PATHS.google_sign_in as never);
  };

  return (
    <React.Fragment>
      {/* `applyInsets={false}` is what makes this edge-to-edge: SafeView's
          default adds `p-4` all round, which boxed the splash in with a padded
          square. WelcomeScreen applies the safe-area insets itself, so it owns
          the padding and the background runs the full 100dvh. */}
      <SafeView
        scrollable={false}
        applyInsets={false}
        containerClassNames="flex-1 bg-[#060a14]"
        safeAreaStyle={{ backgroundColor: '#060a14' }}
      >
        <WelcomeScreen onGetStarted={handleGetStarted} />
      </SafeView>
    </React.Fragment>
  );
}
