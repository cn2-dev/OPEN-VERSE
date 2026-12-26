import { View } from "react-native";
import SafeView from "@/components/SafeView";
import { useNavigation } from "@react-navigation/native";
import { PATHS } from "@/utils/paths";
import WelcomeScreen from "@/screens/WelcomeScreen";
import React from "react";

export default function OnboardingWelcome() {
  const navigation = useNavigation();

  const handleGetStarted = () => {
    navigation.navigate(PATHS.google_sign_in as never);
  };

  return (
    <React.Fragment>
      <SafeView scrollable={false} containerClassNames="flex-1 bg-[#060a14]" safeAreaStyle={{ backgroundColor: '#060a14' }}>
        <WelcomeScreen onGetStarted={handleGetStarted} />
      </SafeView>
    </React.Fragment>
  );
}
