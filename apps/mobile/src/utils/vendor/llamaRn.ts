/**
 * Lightweight stub for the removed `llama.rn` native module.
 *
 * OPEN-VERSE v2.0.0 turns the mobile companion into a thin QR remote for the
 * desktop Hermes (CN2) host, so the heavy on-device GGUF runtime (the
 * llama.cpp bindings) is no longer bundled on the phone. Keeping a stub
 * instead of deleting every call site means:
 *
 *   - the Metro bundle still resolves (no "Unable to resolve module" at build
 *     time, which is what broke the Android CI run),
 *   - every on-device entry point fails with an actionable message instead of
 *     a cryptic native crash, and
 *   - inference simply belongs to the paired desktop host.
 */

/** Shown wherever an on-device runtime is requested from the mobile companion. */
export const ON_DEVICE_RUNTIME_UNAVAILABLE_MESSAGE =
  'On-device inference is not available in the OPEN-VERSE mobile companion. Pair the app with a desktop OPEN-VERSE (Hermes / CN2) host over QR and run the model there.';

/** A single streamed token (raw text) or the accumulated parsed assistant text. */
export type TokenData = {
    /** The raw token emitted by the runtime. */
    token?: string;
    /** The accumulated, parsed assistant text (chat.cpp view). */
    content?: string;
};

/**
 * Sampling / prompt parameters accepted by the runtime. Mirrors the shape the
 * app already sends so every existing call site keeps type checking.
 */
export type CompletionParams = {
    prompt?: string;
    messages?: any[];
    n_predict?: number;
    temperature?: number;
    top_k?: number;
    top_p?: number;
    min_p?: number;
    xtc_threshold?: number;
    xtc_probability?: number;
    typical_p?: number;
    penalty_last_n?: number;
    penalty_repeat?: number;
    penalty_freq?: number;
    penalty_present?: number;
    mirostat?: number;
    mirostat_tau?: number;
    mirostat_eta?: number;
    seed?: number;
    n_probs?: number;
    stop?: string[];
    jinja?: boolean;
    tools?: any[];
    tool_choice?: string;
    reasoning_format?: string;
    enable_thinking?: boolean;
    [key: string]: any;
};

/** A tool call parsed out of the assistant reply. */
export type NativeToolCall = {
    id?: string;
    type?: string;
    function?: { name?: string; arguments?: any };
    [key: string]: any;
};

/** The result of one completion round. */
export type NativeCompletionResult = {
    content: string;
    text: string;
    truncated: boolean;
    stopped_eos: boolean;
    stopped_word: boolean;
    stopped_limit: boolean;
    context_full: boolean;
    tool_calls: NativeToolCall[];
    timings: {
        prompt_n: number;
        predicted_n: number;
        predicted_per_second: number;
        predicted_ms: number;
    };
    [key: string]: any;
};

/** The result of one embedding call. */
export type NativeEmbeddingResult = {
    embedding: number[];
    [key: string]: any;
};

/** The prompt rendered by the model's chat template. */
export type JinjaFormattedChatResult = {
    prompt: string;
    media_paths?: string[];
    [key: string]: any;
};

/** Metadata the app reads off a loaded model. */
export type LlamaModelInfo = {
    metadata?: Record<string, any>;
    chatTemplates?: {
        default?: { addGenerationPrompt?: boolean; [key: string]: any };
        jinja?: {
            toolUse?: boolean;
            defaultCaps?: { tools?: boolean; [key: string]: any };
            [key: string]: any;
        };
        [key: string]: any;
    };
    [key: string]: any;
};

/**
 * Stand-in for the native context. Every call that needs the actual runtime
 * rejects with {@link ON_DEVICE_RUNTIME_UNAVAILABLE_MESSAGE}; the lifecycle
 * helpers are harmless no-ops so cleanup paths never throw.
 */
export class LlamaContext {
    /** ggml devices the context runs on - always empty without the runtime. */
    readonly devices: string[] = [];

    /** Model metadata - empty without the runtime. */
    readonly model: LlamaModelInfo = { metadata: {}, chatTemplates: {} };

    /** The runtime never renders jinja templates here, so this is always false. */
    isJinjaSupported(): boolean {
        return false;
    }

    async initMultimodal(_params: any): Promise<boolean> {
        return false;
    }

    async getMultimodalSupport(): Promise<{ vision: boolean }> {
        return { vision: false };
    }

    async releaseMultimodal(): Promise<void> { }

    async getFormattedChat(
        _messages: any,
        _chatTemplate?: any,
        _options?: any,
    ): Promise<JinjaFormattedChatResult> {
        throw new Error(ON_DEVICE_RUNTIME_UNAVAILABLE_MESSAGE);
    }

    async tokenize(_text: string): Promise<{ tokens: number[] }> {
        throw new Error(ON_DEVICE_RUNTIME_UNAVAILABLE_MESSAGE);
    }

    async detokenize(_tokens: number[]): Promise<string> {
        throw new Error(ON_DEVICE_RUNTIME_UNAVAILABLE_MESSAGE);
    }

    async completion(
        _params: CompletionParams,
        _onToken?: (data: TokenData) => void,
    ): Promise<NativeCompletionResult> {
        throw new Error(ON_DEVICE_RUNTIME_UNAVAILABLE_MESSAGE);
    }

    async stopCompletion(): Promise<void> { }

    async release(): Promise<void> { }

    async embedding(_text: string, _params?: any): Promise<NativeEmbeddingResult> {
        throw new Error(ON_DEVICE_RUNTIME_UNAVAILABLE_MESSAGE);
    }
}

/**
 * Loads a GGUF model into a native context. The mobile companion no longer
 * ships the runtime, so this always rejects.
 */
export async function initLlama(
    _params?: Record<string, any>,
    _progressCallback?: (progress: number) => void,
): Promise<LlamaContext> {
    throw new Error(ON_DEVICE_RUNTIME_UNAVAILABLE_MESSAGE);
}

/** Reads the GGUF header. Rejects, so callers fall back to their estimate. */
export async function loadLlamaModelInfo(_path: string): Promise<Record<string, unknown>> {
    throw new Error(ON_DEVICE_RUNTIME_UNAVAILABLE_MESSAGE);
}

/** Enables/disables the native log stream. A no-op without the runtime. */
export async function toggleNativeLog(_enabled: boolean): Promise<void> { }

/** Subscribes to the native log stream. Returns an unsubscribe function. */
export function addNativeLogListener(
    _listener: (level: string, text: string) => void,
): () => void {
    return () => { };
}
