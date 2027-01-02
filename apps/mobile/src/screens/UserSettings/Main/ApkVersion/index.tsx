import DeviceInfo from "react-native-device-info";
import { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { WarningCircle } from "phosphor-react-native";
import AwaitableAlert from "@/components/AwaitableAlert";
import { installOpenVerseUpdate, probeOpenVerseUpdate, type OpenVerseUpdateInfo } from "@/services/openVerseUpdater";
import { useTranslation } from "react-i18next";

export default function ApkVersion() {
    const { t } = useTranslation();
    const deviceVersion = DeviceInfo.getVersion();
    const [update, setUpdate] = useState<OpenVerseUpdateInfo | null>(null);

    useEffect(() => {
        let cancelled = false;
        // Platform-aware probe: the manifest's top-level version is the desktop
        // release, so compare against THIS platform's entry, not the headline.
        probeOpenVerseUpdate()
            .then(info => { if (!cancelled) setUpdate(info); })
            .catch(error => console.error('fetchRemoteVersion:', error));
        return () => { cancelled = true; };
    }, []);

    return (
        <View className="flex flex-row items-end justify-between">
            <Text style={{ color: '#9F9FA0' }} className="text-sm uppercase">
                {t('settings.version.about')}
            </Text>
            {update === null ? (
                <Text style={{ color: '#888' }} className="text-sm">
                    v{deviceVersion}
                </Text>
            ) : (
                <TouchableOpacity
                    className="flex flex-row items-center gap-1" onPress={async () => {
                        await AwaitableAlert(
                            t('settings.version.update_available_title'),
                            t('settings.version.update_available_message', { version: update.version }),
                            { text: t('settings.version.download_update'), onPress: () => { void installOpenVerseUpdate(update.url) } },
                            { text: t('common.cancel'), onPress: () => { }, style: 'cancel' },
                        )
                    }}>
                    <WarningCircle size={14} color="#ffba00" weight="bold" />
                    <Text style={{ color: '#ffba00' }} className="text-sm">
                        v{deviceVersion} → v{update.version}
                    </Text>
                </TouchableOpacity>
            )}
        </View >
    );
}
