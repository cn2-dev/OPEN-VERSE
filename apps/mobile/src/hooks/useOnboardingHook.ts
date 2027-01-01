import uiStore from "@/store/UIStore";
import { useEffect, useState } from "react";

let repairing: Promise<void> | null = null;

/** One-time marker for the v1.0.7 Welcome -> Google sign-in onboarding gate. */
export const ONBOARDING_GATE_KEY = 'onboarding_gate_v107';

/**
 * The navigator used to treat onboarding as done once its first step was, so quitting partway through dropped the
 * user into the app with the last step never recorded - and the assistant, Quick Actions, sharing and deep links
 * kept asking them to finish setup. Google sign-in (the last step) creates the first workspace, so anyone who has
 * one without the flag got in that way: record the remaining steps as done. Everyone else resumes onboarding.
 * Runs once per launch; both launch hooks await it before reading the onboarding flags.
 *
 * Onboarding is two steps now (welcome -> Google sign-in), so the flags the retired
 * Survey / DataHandling screens used to write are recorded here too. Five live features still gate on
 * `onboarding_data_handling_completed` - deep links, the assistant, quick context, the share target and
 * highlights - and with their screen gone nothing else would ever set it, leaving those features off for good.
 */
export function repairPartialOnboarding(): Promise<void> {
    if (!repairing) repairing = (async () => {
        const gateApplied = await uiStore.getFromStorage(ONBOARDING_GATE_KEY, false);
        if (!gateApplied) {
            // First launch of the v1.0.7 gate (fresh install, upgrade from an older mobile build, or restored
            // backup): clear any legacy onboarding flags once so every device sees Welcome and Google sign-in.
            await uiStore.setToStorage('onboarding_welcome_completed', false);
            await uiStore.setToStorage('onboarding_google_signin_completed', false);
            await uiStore.setToStorage('onboarding_completed', false);
            await uiStore.setToStorage('onboarding_data_handling_completed', false);
            await uiStore.setToStorage(ONBOARDING_GATE_KEY, true);
            return;
        }
        const googleSignInCompleted = await uiStore.getFromStorage('onboarding_google_signin_completed', false);
        // The gate requires Google sign-in, so never auto-complete it from a pre-existing workspace.
        await uiStore.setToStorage('onboarding_data_handling_completed', googleSignInCompleted);
    })().catch((e) => console.error('[Onboarding] could not repair partial onboarding', e));
    return repairing;
}

/**
 * Hook to check if the onboarding is completed
 * Note: this will also listen for the ONBOARDING_COMPLETED event and update the onboardingCompleted state
 * so that we remove the onboarding screens from the navigation stack when no longer needed
 */
export function useOnboardingCompleted(): {
    /**
     * Whether the onboarding is still loading
     */
    loadingOnboardingCompleted: boolean,
    /**
     * Whether the onboarding is completed
     */
    onboardingCompleted: boolean,
} {
    const [loading, setLoading] = useState(true);
    const [onboardingCompleted, setOnboardingCompleted] = useState(false);
    useEffect(() => {
        // The last step, not the first: until it is recorded the onboarding screens must stay in the navigator,
        // or a relaunch mid-onboarding would land on Home with setup never finished.
        repairPartialOnboarding()
            .then(() => uiStore.getFromStorage('onboarding_google_signin_completed', false))
            .then(isOnboardingCompleted => setOnboardingCompleted(isOnboardingCompleted))
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => {
        const onCompleted = () => setOnboardingCompleted(true);
        const onReset = () => setOnboardingCompleted(false);
        const completedSub = uiStore.emitter.addListener(uiStore.globalEvents.ONBOARDING_COMPLETED, onCompleted);
        const resetSub = uiStore.emitter.addListener(uiStore.globalEvents.ONBOARDING_RESET, onReset);
        // Remove only this hook instance's subscriptions so other mounted
        // consumers (e.g. the root navigator) keep receiving these events.
        return () => {
            completedSub.remove();
            resetSub.remove();
        };
    }, []);
    return { loadingOnboardingCompleted: loading, onboardingCompleted };
}
