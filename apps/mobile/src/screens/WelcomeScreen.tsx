import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';

interface WelcomeScreenProps {
  onGetStarted: () => void;
}

const INFINITY_STROKE = 'url(#ovw-emblem-stroke)';
const EMBLEM_CORE = 'url(#ovw-emblem-core)';

export default function WelcomeScreen({ onGetStarted }: WelcomeScreenProps) {
  const { width: screenWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const spinAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 24000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ).start();
  }, [spinAnim]);

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const isSmallScreen = screenWidth < 360;
  // Built per render from the live width: the breakpoints cannot live in a
  // module-scope StyleSheet (they are not in scope there) and this screen is
  // the app's first frame, so it must never throw.
  const styles = useMemo(
    () => createStyles(isSmallScreen, screenWidth),
    [isSmallScreen, screenWidth]
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.glowLeft} pointerEvents="none" />
      <View style={styles.glowRight} pointerEvents="none" />

      <View style={styles.header}>
        <Text style={styles.welcomeTo}>WELCOME TO</Text>
        <Text style={styles.wordmark}>
          OPEN-<Text style={styles.wordmarkRed}>VERSE</Text>
        </Text>
        <Text style={styles.tagline}>
          THINK <Text style={styles.dot}>•</Text> SEARCH <Text style={styles.dot}>•</Text> EXECUTE
        </Text>
      </View>

      <View style={styles.centerpiece}>
        <Animated.View style={[styles.orbitalRingOuter, { transform: [{ rotate: spin }] }]} />
        <View style={styles.orbitalRingInner} />
        <Svg
          style={styles.emblemSvg}
          width={isSmallScreen ? 200 : 240}
          height={isSmallScreen ? 167 : 200}
          viewBox="0 0 240 200"
          preserveAspectRatio="xMidYMid meet"
        >
          <Defs>
            <LinearGradient id="ovw-emblem-stroke" x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#2f81ff" />
              <Stop offset="42%" stopColor="#5b8cff" />
              <Stop offset="58%" stopColor="#ff4d6d" />
              <Stop offset="100%" stopColor="#d7e0ec" />
            </LinearGradient>
            <RadialGradient id="ovw-emblem-core" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
              <Stop offset="60%" stopColor="#7fb4ff" stopOpacity="0.06" />
              <Stop offset="100%" stopColor="#7fb4ff" stopOpacity="0" />
            </RadialGradient>
          </Defs>

          <Circle cx="120" cy="100" r="96" fill={EMBLEM_CORE} />

          <Ellipse
            cx="120"
            cy="100"
            rx="96"
            ry="34"
            fill="none"
            stroke="rgba(150, 200, 255, 0.26)"
            strokeWidth="1"
          />
          <Ellipse
            cx="120"
            cy="100"
            rx="96"
            ry="34"
            fill="none"
            stroke="rgba(150, 200, 255, 0.26)"
            strokeWidth="1"
            transform="rotate(60 120 100)"
          />
          <Ellipse
            cx="120"
            cy="100"
            rx="96"
            ry="34"
            fill="none"
            stroke="rgba(150, 200, 255, 0.26)"
            strokeWidth="1"
            transform="rotate(-60 120 100)"
          />

          <Path
            d="M78,100 C78,68 108,68 120,100 C132,132 162,132 162,100 C162,68 132,68 120,100 C108,132 78,132 78,100"
            fill="none"
            stroke={INFINITY_STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="9"
            filter="drop-shadow(0 0 9px rgba(47, 129, 255, 0.7)) drop-shadow(0 0 26px rgba(255, 77, 109, 0.45))"
          />
        </Svg>
      </View>

      <View style={styles.copy}>
        <Text style={styles.headline}>One AI Assistant. <Text style={styles.wordmarkRed}>Infinite</Text> Possibilities.</Text>
        <Text style={styles.subtitle}>
          Chat with documents, search the web, and execute across your devices.
        </Text>
        <TouchableOpacity
          style={styles.ctaWrap}
          onPress={onGetStarted}
          activeOpacity={0.85}
        >
          <View style={styles.ctaInner}>
            <Text style={styles.ctaText}>Get Started</Text>
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/**
 * Breakpoints are passed in rather than read from a hook so this can run inside
 * `StyleSheet.create`. `textIndent` is web-only and was silently dropped by RN;
 * `letterSpacing` carries the tracking on its own.
 */
function createStyles(isSmallScreen: boolean, screenWidth: number) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: '#060a14',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
    },
    glowLeft: {
      position: 'absolute',
      top: '28%',
      left: -80,
      width: 220,
      height: 220,
      borderRadius: 110,
      backgroundColor: 'rgba(37, 99, 235, 0.18)',
    },
    glowRight: {
      position: 'absolute',
      top: '34%',
      right: -80,
      width: 220,
      height: 220,
      borderRadius: 110,
      backgroundColor: 'rgba(239, 68, 68, 0.16)',
    },
    header: {
      alignItems: 'center',
      marginBottom: 8,
    },
    welcomeTo: {
      color: '#7ac8ff',
      fontSize: 11,
      fontWeight: '600',
      letterSpacing: 4,
      textTransform: 'uppercase',
      marginBottom: 6,
    },
    wordmark: {
      color: '#FAFAFA',
      fontSize: isSmallScreen ? 26 : 32,
      fontWeight: '800',
      letterSpacing: 2,
    },
    wordmarkRed: {
      color: '#EF4444',
    },
    tagline: {
      color: 'rgba(202, 224, 246, 0.72)',
      fontSize: 10,
      fontWeight: '500',
      letterSpacing: 3.2,
      textTransform: 'uppercase',
      marginTop: 8,
    },
    dot: {
      color: '#EF4444',
    },
    centerpiece: {
      alignItems: 'center',
      justifyContent: 'center',
      height: isSmallScreen ? 220 : 260,
      marginVertical: 12,
    },
    emblemSvg: {
      width: isSmallScreen ? 200 : 240,
      height: isSmallScreen ? 167 : 200,
    },
    orbitalRingOuter: {
      position: 'absolute',
      width: isSmallScreen ? 200 : 240,
      height: isSmallScreen ? 167 : 200,
      borderRadius: isSmallScreen ? 100 : 120,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: 'rgba(56, 189, 248, 0.4)',
    },
    orbitalRingInner: {
      position: 'absolute',
      width: isSmallScreen ? 164 : 196,
      height: isSmallScreen ? 164 : 196,
      borderRadius: isSmallScreen ? 82 : 98,
      borderWidth: 1,
      borderColor: 'rgba(239, 68, 68, 0.35)',
    },
    copy: {
      alignItems: 'center',
    },
    headline: {
      color: '#FAFAFA',
      fontSize: isSmallScreen ? 18 : 22,
      fontWeight: '700',
      textAlign: 'center',
      marginBottom: 10,
      lineHeight: 30,
    },
    subtitle: {
      color: '#A1A1AA',
      fontSize: isSmallScreen ? 12 : 14,
      textAlign: 'center',
      lineHeight: 20,
      marginBottom: 28,
      paddingHorizontal: 16,
    },
    ctaWrap: {
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: '#2563EB',
      borderRightColor: '#EF4444',
      backgroundColor: 'rgba(9, 13, 24, 0.9)',
      alignSelf: 'center',
      width: Math.min(screenWidth * 0.85, 300),
    },
    ctaInner: {
      paddingVertical: 16,
      alignItems: 'center',
    },
    ctaText: {
      color: '#FAFAFA',
      fontSize: 16,
      fontWeight: '700',
      letterSpacing: 0.4,
    },
  });
}
