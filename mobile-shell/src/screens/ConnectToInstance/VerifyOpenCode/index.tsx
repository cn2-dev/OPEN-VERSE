import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from "react-native";
import SafeView from "@/components/SafeView";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft, CheckCircle, Loader } from "phosphor-react-native";
import { PATHS } from "@/utils/paths";
import { useNavigation } from "@react-navigation/native";
import uiStore from "@/store/UIStore";
import { IOpenCodeConnection } from "..";
import OpenCodeExternal from "@/utils/OpenCodeExternal";
import { useTranslation } from "react-i18next";

interface VerifyOpenCodeViewProps {
    params: {
        serverUrl: string;
        pairingToken: string;
        expiresAt: number;
    };
}

export function VerifyOpenCodeView({ params }: VerifyOpenCodeViewProps) {
    const { t } = useTranslation();
    const insets = useSafeAreaInsets();
    const navigation = useNavigation();

    const serverUrl = params?.serverUrl ?? '';
    const pairingToken = params?.pairingToken ?? '';
    const expiresAt = params?.expiresAt ?? 0;

    const [status, setStatus] = useState<'checking' | 'creating_session' | 'connected' | 'error'>('checking');
    const [message, setMessage] = useState(t('connect.verify_opencode.checking'));
    const [sessionId, setSessionId] = useState<string | null>(null);
    const [client, setClient] = useState<OpenCodeExternal | null>(null);

    const goBack = () => {
        navigation.reset({
            index: 0,
            routes: [{ name: PATHS.connect_to_instance, params: { page: 'start' } }],
        });
        return true;
    };

    useEffect(() => {
        async function verifyAndConnect() {
            if (!serverUrl || !pairingToken) {
                setStatus('error');
                setMessage(t('connect.verify_opencode.invalid_params'));
                return;
            }

            // Check if token is expired
            if (Date.now() / 1000 > expiresAt) {
                setStatus('error');
                setMessage(t('connect.verify_opencode.token_expired'));
                return;
            }

            const openCodeClient = new OpenCodeExternal(serverUrl, '');
            setClient(openCodeClient);

            try {
                // Verify health
                setStatus('checking');
                setMessage(t('connect.verify_opencode.checking_server'));
                const health = await openCodeClient.healthCheck();
                console.log('OpenCode server health:', health);

                // Create session
                setStatus('creating_session');
                setMessage(t('connect.verify_opencode.creating_session'));
                const session = await openCodeClient.createSession();
                setSessionId(session.id);
                console.log('Created session:', session);

                // Save connection
                await uiStore.setToStorage('current_opencode_connection', {
                    serverUrl,
                    pairingToken,
                    sessionId: session.id,
                });

                // Add to connections list
                const connections = await uiStore.getFromStorage('opencode_connections', []) as any[];
                connections.push({ serverUrl, pairingToken, sessionId: session.id, createdAt: Date.now() });
                await uiStore.setToStorage('opencode_connections', connections);

                setStatus('connected');
                setMessage(t('connect.verify_opencode.connected'));

                // Navigate to session/chat screen
                setTimeout(() => {
                    navigation.reset({
                        index: 0,
                        routes: [{
                            name: PATHS.workspace_chat,
                            params: { opencodeSession: { serverUrl, sessionId: session.id } }
                        }],
                    });
                }, 1500);

            } catch (error) {
                console.error('OpenCode verification error:', error);
                setStatus('error');
                setMessage((error as Error).message || t('connect.verify_opencode.failed'));
            }
        }

        verifyAndConnect();
    }, [serverUrl, pairingToken, expiresAt, navigation]);

    if (status === 'checking' || status === 'creating_session') {
        return (
            <SafeView
                scrollable={false}
                safeAreaClassNames="pt-[21px]"
                containerClassNames="flex-1 flex flex-col"
                safeAreaStyle={{ backgroundColor: '#060A14' }}
            >
                <View style={{ paddingHorizontal: 30, paddingTop: insets.top, paddingBottom: 76 }} className="w-full flex flex-row items-center justify-center relative">
                    <TouchableOpacity onPress={goBack} className="absolute top-8 left-0 flex flex-row items-center gap-2">
                        <ArrowLeft size={24} color="#FFF" weight="bold" />
                    </TouchableOpacity>
                    <Text style={{ maxWidth: '80%' }} numberOfLines={1} ellipsizeMode="middle" className="text-white text-lg font-medium">{t('connect.verify_opencode.title')}</Text>
                </View>

                <View style={{ gap: 24 }} className="w-full flex flex-col items-center justify-center flex-1">
                    <Loader size={48} color="#EF4444" weight="bold" className="animate-spin" />
                    <Text style={{ textAlign: 'center', fontSize: 18 }} className="text-white text-lg">{message}</Text>
                    <Text style={{ textAlign: 'center', fontSize: 14 }} className="text-white/60">{t('connect.verify_opencode.please_wait')}</Text>
                </View>
            </SafeView>
        );
    }

    if (status === 'connected') {
        return (
            <SafeView
                scrollable={false}
                safeAreaClassNames="pt-[21px]"
                containerClassNames="flex-1 flex flex-col"
                safeAreaStyle={{ backgroundColor: '#060A14' }}
            >
                <View style={{ paddingHorizontal: 30, paddingTop: insets.top, paddingBottom: 76 }} className="w-full flex flex-row items-center justify-center relative">
                    <TouchableOpacity onPress={goBack} className="absolute top-8 left-0 flex flex-row items-center gap-2">
                        <ArrowLeft size={24} color="#FFF" weight="bold" />
                    </TouchableOpacity>
                    <Text style={{ maxWidth: '80%' }} numberOfLines={1} ellipsizeMode="middle" className="text-white text-lg font-medium">{t('connect.verify_opencode.title')}</Text>
                </View>

                <View style={{ gap: 24 }} className="w-full flex flex-col items-center justify-center flex-1">
                    <CheckCircle size={64} color="#22C55E" weight="bold" />
                    <Text style={{ textAlign: 'center', fontSize: 20 }} className="text-white text-xl font-medium">{t('connect.verify_opencode.connected')}</Text>
                    <Text style={{ textAlign: 'center', fontSize: 14 }} className="text-white/60">{t('connect.verify_opencode.redirecting')}</Text>
                    <Loader size={32} color="#EF4444" weight="bold" className="animate-spin" />
                </View>
            </SafeView>
        );
    }

    // Error state
    return (
        <SafeView
            scrollable={false}
            safeAreaClassNames="pt-[21px]"
            containerClassNames="flex-1 flex flex-col"
            safeAreaStyle={{ backgroundColor: '#060A14' }}
        >
            <View style={{ paddingHorizontal: 30, paddingTop: insets.top, paddingBottom: 76 }} className="w-full flex flex-row items-center justify-center relative">
                <TouchableOpacity onPress={goBack} className="absolute top-8 left-0 flex flex-row items-center gap-2">
                    <ArrowLeft size={24} color="#FFF" weight="bold" />
                </TouchableOpacity>
                <Text style={{ maxWidth: '80%' }} numberOfLines={1} ellipsizeMode="middle" className="text-white text-lg font-medium">{t('connect.verify_opencode.title')}</Text>
            </View>

            <View style={{ gap: 24 }} className="w-full flex flex-col items-center justify-center flex-1">
                <Text style={{ textAlign: 'center' }} className="text-red-500 text-xl">{t('common.error')}</Text>
                <Text style={{ textAlign: 'center' }} className="text-white text-sm">{message}</Text>
                <TouchableOpacity onPress={goBack} className="bg-white rounded-full px-6 py-3">
                    <Text className="text-black text-sm font-medium">{t('connect.verify_opencode.go_back')}</Text>
                </TouchableOpacity>
            </View>
        </SafeView>
    );
}