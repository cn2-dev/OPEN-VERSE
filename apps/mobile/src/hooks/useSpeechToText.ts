import { useState, useCallback } from 'react';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';

/**
 * Whether this build can dictate at all.
 *
 * Speech-to-text is a desktop-only capability: the native recognizer
 * (`@react-native-voice/voice`) was dropped from the mobile companion in
 * v2.0.0 - together with the on-device GGUF runtime it shipped alongside -
 * because the app is now a thin QR remote for the desktop Hermes (CN2) host.
 */
export const SPEECH_TO_TEXT_AVAILABLE = false;

export interface SpeechToTextInterface {
    /**
     * Whether dictation is available on this build. The mobile companion is a
     * lightweight QR remote for the desktop Hermes (CN2) host, so it no longer
     * bundles the native speech recognizer and reports `false`.
     */
    available: boolean;
    isListening: boolean;
    /**
     * Normalized input loudness in [0, 1], updated on the UI thread as the OS
     * reports microphone levels. Read it from a reanimated worklet so the
     * waveform can react without re-rendering React on every sample.
     */
    volume: SharedValue<number>;
    startListening: () => Promise<void>;
    stopListening: () => Promise<void>;
    toggleListening: () => Promise<void>;
}

/**
 * Speech-to-text is a desktop-only capability.
 *
 * Keeping the hook (and its public shape) means every screen can still ask for
 * the microphone affordance and simply hides it when the platform cannot
 * provide one, instead of crashing on a missing native module.
 */
export default function useSpeechToText(
    _onTranscript: (text: string) => void,
): SpeechToTextInterface {
    const [isListening] = useState(false);
    const volume = useSharedValue(0);

    const stopListening = useCallback(async () => {
        volume.value = 0;
    }, [volume]);

    const startListening = useCallback(async () => {
        // Nothing to start: the recognizer is not part of the mobile build.
        console.warn('[STT] speech-to-text is only available in the desktop app');
    }, []);

    const toggleListening = useCallback(async () => {
        if (isListening) {
            await stopListening();
            return;
        }
        await startListening();
    }, [isListening, startListening, stopListening]);

    return {
        available: SPEECH_TO_TEXT_AVAILABLE,
        isListening,
        volume,
        startListening,
        stopListening,
        toggleListening,
    };
}
