import { ActivityIndicator, Alert, ScrollView, Text, TouchableOpacity, View } from "react-native";
import SafeView from "@/components/SafeView";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft, Cloud, Laptop, QrCode } from "phosphor-react-native";
import { PATHS } from "@/utils/paths";
import useHighjackBackButtonPress from "@/hooks/useHighjackBackButtonPress";
import { useEffect, useState } from "react";
import { useNavigation } from "@react-navigation/native";
import { Camera, CameraDevice, useCameraPermission, getCameraDevice, useCodeScanner } from "react-native-vision-camera";
import uiStore from "@/store/UIStore";
import { IExternalConnection, unregisterConnection } from "../index";
import { useTranslation } from "react-i18next";
import OpenCodeExternal from "@/utils/OpenCodeExternal";

export function MainView() {
    const { t } = useTranslation();
    const [existingConnections, setExistingConnections] = useState<IExternalConnection[]>([]);
    const [pairingToken, setPairingToken] = useState<string | null>(null);
    const [qrCodeData, setQrCodeData] = useState<string | null>(null);
    const [serverUrl, setServerUrl] = useState<string>('');
    const [password, setPassword] = useState<string>('');
    const [showManualEntry, setShowManualEntry] = useState(false);
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();

    function goHome() {
        navigation.reset({
            index: 0,
            // @ts-ignore
            routes: [{ name: PATHS.home }],
        });
        return true;
    }

    async function fetchPairingToken() {
        if (!serverUrl || !password) {
            Alert.alert(t('connect.manual_entry.title'), t('connect.manual_entry.fill_fields'));
            return;
        }
        try {
            const client = new OpenCodeExternal(serverUrl, password);
            const pairing = await client.getPairingToken();
            setPairingToken(pairing.token);
            setQrCodeData(pairing.qr_code);
            Alert.alert(
                t('connect.manual_entry.pairing_generated'),
                t('connect.manual_entry.scan_with_app'),
                [{ text: t('common.ok') }]
            );
        } catch (error) {
            Alert.alert(t('common.error'), (error as Error).message);
        }
    }

    function onQRCodeScanned(qrCodeData: string) {
        try {
            // Try to parse as OpenCode pairing QR code (base64 encoded JSON)
            let parsed: any;
            try {
                const decoded = atob(qrCodeData.replace(/^data:.*?base64,/, ''));
                parsed = JSON.parse(decoded);
            } catch {
                // Not base64 JSON, try as URL
                const connectionUrl = new URL(qrCodeData);
                if (connectionUrl.protocol !== 'http:' && connectionUrl.protocol !== 'https:') throw new Error('Invalid connection URL');
                if (connectionUrl.pathname === '/api/mobile') {
                    // Legacy AnythingLLM format
                    const regToken = connectionUrl.searchParams.get('t');
                    if (!regToken) throw new Error('No valid registration token found');
                    connectionUrl.searchParams.delete('t');
                    navigation.reset({
                        index: 0,
                        routes: [{ name: PATHS.connect_to_instance, params: { page: 'verify', connectionUrl: connectionUrl.toString(), registrationToken: regToken } }],
                    });
                    return true;
                }
                // Assume it's a bare server URL - navigate to manual entry with pre-filled URL
                setServerUrl(qrCodeData);
                setShowManualEntry(true);
                return true;
            }

            // OpenCode pairing format
            if (parsed.version && parsed.server_url && parsed.token) {
                // Navigate to verify with OpenCode pairing token
                navigation.reset({
                    index: 0,
                    routes: [{
                        name: PATHS.connect_to_instance,
                        params: {
                            page: 'verify_opencode',
                            serverUrl: parsed.server_url,
                            pairingToken: parsed.token,
                            expiresAt: parsed.expires_at
                        }
                    }],
                });
                return true;
            }

            throw new Error('Unrecognized QR code format');
        } catch (error) {
            Alert.alert(t('common.error'), (error as Error).message);
            return false;
        }
    }

    useEffect(() => {
        uiStore
            .getFromStorage('anythingllm_external_connections', [])
            .then((connections) => setExistingConnections(connections));
    }, []);
    useHighjackBackButtonPress(goHome);

    return (
        <SafeView
            scrollable={false}
            safeAreaClassNames="pt-[21px]"
            containerClassNames="flex-1 flex flex-col"
            safeAreaStyle={{ backgroundColor: '#1B1B1E' }}
        >
            {/* Header */}
            <View style={{ paddingHorizontal: 30, paddingTop: insets.top, paddingBottom: 76 }} className="w-full flex flex-row items-center justify-center relative">
                <TouchableOpacity onPress={goHome} className="absolute top-8 left-0 flex flex-row items-center gap-2">
                    <ArrowLeft size={24} color="#FFF" weight="bold" />
                </TouchableOpacity>
                <Text style={{ maxWidth: '80%' }} numberOfLines={1} ellipsizeMode="middle" className="text-white text-lg font-medium">{t('connect.title')}</Text>
            </View>

            <View style={{ gap: 20 }} className="w-full flex flex-col items-center justify-center">
                <CameraView onScanReceived={onQRCodeScanned} />
                <Text style={{ textAlign: 'center', fontSize: 14, width: '80%' }} className="text-white/80">
                    {t('connect.scan_description')}
                </Text>
            </View>

            {/* Manual entry for OpenCode server */}
            <TouchableOpacity
                onPress={() => setShowManualEntry(true)}
                style={{ paddingVertical: 12, paddingHorizontal: 24, borderWidth: 1, borderColor: '#38BDF8', borderRadius: 8 }}
                className="w-full flex flex-row items-center justify-center gap-2"
            >
                <QrCode size={20} color="#38BDF8" weight="bold" />
                <Text className="text-white text-sm">{t('connect.manual_entry.button')}</Text>
            </TouchableOpacity>

            {showManualEntry && (
                <View style={{ width: '90%', padding: 16, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12, borderWidth: 1, borderColor: '#333' }} className="w-full flex flex-col items-center gap-4">
                    <View className="w-full flex flex-col gap-2">
                        <Text className="text-white/70 text-xs">{t('connect.manual_entry.server_url_label')}</Text>
                        <input
                            type="text"
                            value={serverUrl}
                            onChangeText={setServerUrl}
                            placeholder="http://192.168.1.100:8643"
                            style={{ width: '100%', padding: 12, backgroundColor: '#0A0E17', borderRadius: 8, borderWidth: 1, borderColor: '#333', color: '#FFF', fontSize: 14 }}
                        />
                    </View>
                    <View className="w-full flex flex-col gap-2">
                        <Text className="text-white/70 text-xs">{t('connect.manual_entry.password_label')}</Text>
                        <input
                            type="password"
                            value={password}
                            onChangeText={setPassword}
                            placeholder={t('connect.manual_entry.password_placeholder')}
                            style={{ width: '100%', padding: 12, backgroundColor: '#0A0E17', borderRadius: 8, borderWidth: 1, borderColor: '#333', color: '#FFF', fontSize: 14 }}
                        />
                    </View>
                    <View className="w-full flex flex-row gap-4">
                        <TouchableOpacity onPress={() => { setShowManualEntry(false); setServerUrl(''); setPassword(''); }} style={{ flex: 1, padding: 12, backgroundColor: '#333', borderRadius: 8 }} className="flex flex-row items-center justify-center">
                            <Text className="text-white">{t('common.cancel')}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={fetchPairingToken} style={{ flex: 1, padding: 12, backgroundColor: '#2563EB', borderRadius: 8 }} className="flex flex-row items-center justify-center">
                            <Text className="text-white">{t('connect.manual_entry.generate')}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {qrCodeData && (
                <View style={{ width: '90%', padding: 16, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12, borderWidth: 1, borderColor: '#22C55E' }} className="w-full flex flex-col items-center gap-4">
                    <Text className="text-green-400 text-sm font-medium">{t('connect.manual_entry.qr_generated')}</Text>
                    <Text style={{ textAlign: 'center', fontSize: 12 }} className="text-white/60">{t('connect.manual_entry.scan_instructions')}</Text>
                    <View style={{ width: 200, height: 200, backgroundColor: '#FFF', borderRadius: 8 }}>
                        <input
                            type="text"
                            value={qrCodeData}
                            readOnly={true}
                            style={{ width: '100%', height: '100%', padding: 8, fontSize: 10, fontFamily: 'monospace' }}
                        />
                    </View>
                    <TouchableOpacity onPress={() => { setQrCodeData(null); setPairingToken(null); }} style={{ padding: 12, backgroundColor: '#EF4444', borderRadius: 8 }} className="flex flex-row items-center justify-center">
                        <Text className="text-white">{t('common.dismiss')}</Text>
                    </TouchableOpacity>
                </View>
            )}

            {existingConnections.length > 0 && (
                <View className="w-full flex flex-col items-center justify-center" style={{ paddingTop: 33 }}>
                    <Text className="text-white text-lg font-medium">{t('connect.previous_connections')}</Text>
                    <ScrollView
                        style={{ maxHeight: 150 }}
                        contentContainerStyle={{ gap: 8, paddingTop: 8 }}
                        contentContainerClassName="w-full flex flex-col items-center justify-center"
                    >
                        {existingConnections.map((connection, index) => (
                            <TouchableOpacity
                                key={index}
                                style={{ gap: 8, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: 'rgba(255, 255, 255, 0.1)' }}
                                className="flex flex-row items-center justify-center rounded-lg"
                                onLongPress={() => unregisterConnection(connection)
                                    .then((newConnections) => setExistingConnections(newConnections))
                                    .catch((error) => console.error(error))
                                }
                                onPress={() => {
                                    uiStore.setToStorage('current_anythingllm_external_connection', connection);
                                    navigation.reset({
                                        index: 0,
                                        // @ts-ignore
                                        routes: [{ name: PATHS.connect_to_instance, params: { page: 'import' } }],
                                    });
                                }}
                            >
                                {connection.platform === 'desktop' && <Laptop size={16} color="#7cd4fd" weight="bold" />}
                                {connection.platform === 'server' && <Cloud size={16} color="#7cd4fd" weight="bold" />}
                                <Text className="text-white text-lg">{new URL(connection.connectionUrl).hostname}</Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>
            )}
        </SafeView >
    );
}

interface CameraViewProps {
    onScanReceived: (qrCode: any) => void;
}

function CameraView({ onScanReceived }: CameraViewProps) {
    const [loading, setLoading] = useState(true);
    const [device, setDevice] = useState<CameraDevice | null>(null);
    const { hasPermission, requestPermission } = useCameraPermission();
    const codeScanner = useCodeScanner({
        codeTypes: ['qr'],
        onCodeScanned: (codes) => {
            onScanReceived(codes[0].value);
        }
    })

    useEffect(() => {
        if (hasPermission) {
            const device = getCameraDevice(Camera.getAvailableCameraDevices(), 'back');
            if (device) setDevice(device);
            setLoading(false);
            return;
        }
        requestPermission().then((granted) => {
            if (granted) {
                const device = getCameraDevice(Camera.getAvailableCameraDevices(), 'back');
                if (device) setDevice(device);
                setLoading(false);
            }
        });
    }, []);

    if (loading || !device) return <ActivityIndicator size="large" color="#fff" />;
    return (
        <View style={{ height: 320, width: 320, borderWidth: 1, overflow: 'hidden' }} className="w-full flex flex-col items-center justify-center mx-auto border-white/40 rounded-lg">
            <Camera
                style={{ flex: 1, width: '100%', height: '100%' }}
                device={device}
                isActive={true}
                codeScanner={codeScanner}
            />
        </View>
    );
}