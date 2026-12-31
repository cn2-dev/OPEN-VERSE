import { ActivityIndicator, Text, View } from "react-native";
import SafeView from "@/components/SafeView";
import TopBar from "@/components/TopBar";
import useRedirect from "@/hooks/useRedirect";
import useLlmPreference from "@/hooks/useLLMPreference";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import useWorkspaceThread from "@/hooks/useWorkspaceThread";
import useChatInfoEmit from "@/hooks/useChatInfoEmit";
import PromptInput from "../WorkspaceChat/PromptInput";
import useAttachments, { AttachmentsProvider } from "@/hooks/useAttachments";
import ChatHistory from "../WorkspaceChat/ChatHistory";
import { ChatHandlerWrapper } from "@/hooks/useChatHandler";

import SettingsActionSheet from "../WorkspaceChat/PromptInput/Actions/Settings";
import AttachmentsActionSheet from "../WorkspaceChat/PromptInput/Actions/Attachments";
import ToolsActionSheet from "../WorkspaceChat/PromptInput/Actions/Settings/Tools";
import WorkspaceFilesActionSheet from "../WorkspaceChat/PromptInput/Actions/Settings/Files";
import CitationsActionSheet from "../WorkspaceChat/ChatHistory/CitationsActionSheet";
import MessageActionsSheet from "../WorkspaceChat/ChatHistory/MessageActionsSheet";
import DraftSheet from "../WorkspaceChat/ChatHistory/DraftSheet";

/**
 * OPEN-VERSE v2.0.6 — the Tasks view: the Hermes Agent message stream with the
 * bottom composer, ported natively to React Native + NativeWind.
 *
 * Mirrors `hermes-agent/apps/desktop` structure: a left collapsible drawer
 * (New task, Home, Search tasks, Automations, recent Tasks, profile footer)
 * plus a main message stream and a bottom composer with safe-area padding.
 */
export default function TasksScreen() {
  useRedirect();
  const { t } = useTranslation();
  const { wsSlug, threadSlug } = useChatInfoEmit();
  const { LLMProvider, isLoading: isLoadingProvider, error, fetchLLMPreference } = useLlmPreference();
  const { loadingWorkspaceThread, workspace, thread, error: errorWorkspaceThread } = useWorkspaceThread(wsSlug, threadSlug);
  const attachmentHandler = useAttachments(wsSlug, threadSlug);

  useEffect(() => {
    fetchLLMPreference();
  }, [wsSlug, threadSlug]);

  if (isLoadingProvider || loadingWorkspaceThread) return <LoadingView />;
  if (error) return <ErrorView title={t('chat.error_loading_provider')} error={error} />;
  if (errorWorkspaceThread) return <ErrorView title={t('chat.error_loading_thread')} error={errorWorkspaceThread} />;
  return (
    <SafeView scrollable={false} safeAreaClassNames="pt-[21px]" containerClassNames="flex-1 flex flex-col" applyGradient safeAreaStyle={{ backgroundColor: '#000' }}>
      <TopBar workspace={workspace} thread={thread} />

      <ChatHandlerWrapper workspace={workspace} thread={thread} llmProvider={LLMProvider!}>
        <AttachmentsProvider value={attachmentHandler}>
          <ChatHistory />
          <PromptInput attachmentHandler={attachmentHandler} />
        </AttachmentsProvider>
        <MessageActionsSheet workspace={workspace} thread={thread} />
      </ChatHandlerWrapper>

      <SettingsActionSheet workspace={workspace} thread={thread} />
      <AttachmentsActionSheet workspace={workspace} thread={thread} attachmentHandler={attachmentHandler} />
      <ToolsActionSheet />
      <WorkspaceFilesActionSheet workspace={workspace} thread={thread} />
      <CitationsActionSheet />
      <DraftSheet />
    </SafeView >
  );
}

function LoadingView() {
  return (
    <SafeView scrollable={false} safeAreaClassNames="pt-[21px]" applyGradient safeAreaStyle={{ backgroundColor: '#000' }}>
      <TopBar />
      <View className="flex h-[80vh] justify-center items-center">
        <ActivityIndicator size="large" color="#fff" />
      </View>
    </SafeView>
  );
}

function ErrorView({ title, error }: { title: string, error: any }) {
  const { t } = useTranslation();
  return (
    <SafeView scrollable={false} safeAreaClassNames="pt-[21px]" applyGradient safeAreaStyle={{ backgroundColor: '#000' }}>
      <TopBar />
      <View className="flex h-[80vh] justify-center items-center">
        <Text className="text-red-500">{title}</Text>
        <Text className="text-red-500">{error?.message || t('chat.unknown_error')}</Text>
      </View>
    </SafeView>
  );
}
