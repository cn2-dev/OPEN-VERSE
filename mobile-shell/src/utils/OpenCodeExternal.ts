import { Platform } from "react-native";
import { getDeviceName } from "react-native-device-info";
import i18n from "@/i18n";

/**
 * OpenCode-compatible API client for OPEN-VERSE mobile app.
 * Works with the Hermes gateway's opencode_server platform adapter.
 * 
 * Endpoints:
 * - GET /health - Health check
 * - GET /pair - Generate pairing token + QR code
 * - GET /event?session=<id> - SSE event stream (v1)
 * - GET /api/event?session=<id> - SSE event stream (v2)
 * - POST /session - Create session
 * - GET /session/{id} - Get session
 * - POST /session/{id}/message - Send message
 * - POST /session/{id}/approve - Approve permission
 * - POST /session/{id}/deny - Deny permission
 * - GET /session/{id}/diff - Get file diff
 * 
 * Authentication: Basic Auth with username "opencode" and password from OPENCODE_SERVER_PASSWORD
 */

export type OpenCodeSession = {
    id: string;
    directory: string;
    model: string;
    agent?: string;
    status: 'active' | 'ended';
    created_at: string;
    message_count: number;
    tool_call_count: number;
};

export type OpenCodeMessage = {
    message_id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: string;
};

export type OpenCodeEvent = {
    event: string;
    data: any;
    session_id?: string;
    timestamp: string;
};

export type PairingData = {
    token: string;
    qr_code: string; // base64 encoded JSON
    expires_in: number;
    server_url: string;
};

export type ApprovalRequest = {
    approval_id: string;
    command: string;
    description: string;
    choices: string[];
    smart_denied?: boolean;
    allow_session?: boolean;
    allow_permanent?: boolean;
};

export type DiffFile = {
    path: string;
    old_content?: string;
    new_content?: string;
    is_new: boolean;
    is_deleted: boolean;
};

class OpenCodeExternal {
    /** Base URL for the OpenCode server (e.g., http://192.168.1.100:8643) */
    readonly baseUrl: string;
    /** Basic auth password */
    readonly password: string;
    /** Current session ID */
    sessionId: string | null = null;
    /** SSE event source for real-time updates */
    private eventSource: EventSource | null = null;
    /** Event listeners */
    private listeners: Map<string, Set<(data: any) => void>> = new Map();

    constructor(baseUrl: string, password: string) {
        if (!this.isValidUrl(baseUrl)) throw new Error('Invalid URL');
        this.baseUrl = baseUrl.replace(/\/$/, '');
        this.password = password;
    }

    private isValidUrl(url: string): boolean {
        try {
            new URL(url);
            return url.startsWith('http://') || url.startsWith('https://');
        } catch {
            return false;
        }
    }

    private getAuthHeader(): string {
        const credentials = btoa(`opencode:${this.password}`);
        return `Basic ${credentials}`;
    }

    private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
        const response = await fetch(`${this.baseUrl}${path}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': this.getAuthHeader(),
                ...options.headers,
            },
        });

        if (!response.ok) {
            let errorMsg = `HTTP ${response.status}: ${response.statusText}`;
            try {
                const errorData = await response.json();
                errorMsg = errorData.error || errorMsg;
            } catch {}
            throw new Error(i18n.t('opencode.api_error', { error: errorMsg }));
        }

        if (response.status === 204) return {} as T;
        return response.json();
    }

    // ---- Health & Pairing ----

    /** Check server health */
    async healthCheck(): Promise<{ status: string; version: string; protocol: string }> {
        return this.request<{ status: string; version: string; protocol: string }>('/health');
    }

    /** Generate a pairing token and QR code */
    async getPairingToken(): Promise<PairingData> {
        return this.request<PairingData>('/pair');
    }

    // ---- Session Management ----

    /** Create a new session */
    async createSession(options?: { directory?: string; model?: string; agent?: string }): Promise<OpenCodeSession> {
        const session = await this.request<OpenCodeSession>('/session', {
            method: 'POST',
            body: JSON.stringify(options || {}),
        });
        this.sessionId = session.id;
        return session;
    }

    /** Get session details */
    async getSession(sessionId?: string): Promise<OpenCodeSession> {
        const id = sessionId || this.sessionId;
        if (!id) throw new Error('No session ID');
        return this.request<OpenCodeSession>(`/session/${id}`);
    }

    /** Send a message to the session */
    async sendMessage(content: string, role: 'user' | 'assistant' = 'user'): Promise<{ message_id: string; run_id: string }> {
        if (!this.sessionId) throw new Error('No active session');
        return this.request<{ message_id: string; run_id: string }>(`/session/${this.sessionId}/message`, {
            method: 'POST',
            body: JSON.stringify({ content, role }),
        });
    }

    /** Approve a permission request */
    async approve(approvalId: string, choice: 'once' | 'session' | 'always' = 'once'): Promise<{ status: string }> {
        if (!this.sessionId) throw new Error('No active session');
        return this.request<{ status: string }>(`/session/${this.sessionId}/approve`, {
            method: 'POST',
            body: JSON.stringify({ approval_id: approvalId, choice }),
        });
    }

    /** Deny a permission request */
    async deny(approvalId: string, reason: string = 'User denied'): Promise<{ status: string }> {
        if (!this.sessionId) throw new Error('No active session');
        return this.request<{ status: string }>(`/session/${this.sessionId}/deny`, {
            method: 'POST',
            body: JSON.stringify({ approval_id: approvalId, reason }),
        });
    }

    /** Get file diff for the session */
    async getDiff(): Promise<{ diffs: DiffFile[] }> {
        if (!this.sessionId) throw new Error('No active session');
        return this.request<{ diffs: DiffFile[] }>(`/session/${this.sessionId}/diff`);
    }

    // ---- SSE Event Stream ----

    /** Connect to the SSE event stream for real-time updates */
    connectEventStream(sessionId?: string, version: 1 | 2 = 2): EventSource {
        const id = sessionId || this.sessionId;
        const path = version === 1 ? '/event' : '/api/event';
        const url = `${this.baseUrl}${path}${id ? `?session=${id}` : ''}`;

        // Close existing connection
        if (this.eventSource) {
            this.eventSource.close();
        }

        // Create new EventSource with basic auth via URL (since EventSource doesn't support custom headers)
        const authUrl = url.replace(/^https?:\/\//, `http://opencode:${encodeURIComponent(this.password)}@`);

        this.eventSource = new EventSource(authUrl);

        this.eventSource.onopen = () => {
            this.emit('connected', { session_id: id });
        };

        this.eventSource.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                this.emit(event.type || 'message', data);
            } catch {
                this.emit('raw', event.data);
            }
        };

        this.eventSource.onerror = (error) => {
            this.emit('error', error);
        };

        return this.eventSource;
    }

    /** Close the SSE connection */
    closeEventStream(): void {
        if (this.eventSource) {
            this.eventSource.close();
            this.eventSource = null;
        }
    }

    /** Add an event listener */
    on(event: string, callback: (data: any) => void): () => void {
        if (!this.listeners.has(event)) {
            this.listeners.set(event, new Set());
        }
        this.listeners.get(event)!.add(callback);
        return () => this.off(event, callback);
    }

    /** Remove an event listener */
    off(event: string, callback: (data: any) => void): void {
        this.listeners.get(event)?.delete(callback);
    }

    /** Emit an event to all listeners */
    private emit(event: string, data: any): void {
        this.listeners.get(event)?.forEach(cb => cb(data));
        this.listeners.get('*')?.forEach(cb => cb(event, data));
    }

    // ---- Voice/Hex Code ----

    /** Transcribe voice audio (placeholder for future implementation) */
    async transcribeVoice(audioBlob: Blob): Promise<{ text: string; language: string; duration_ms: number }> {
        const formData = new FormData();
        formData.append('audio', audioBlob, 'recording.webm');

        const response = await fetch(`${this.baseUrl}/voice/transcribe`, {
            method: 'POST',
            headers: {
                'Authorization': this.getAuthHeader(),
            },
            body: formData,
        });

        if (!response.ok) {
            throw new Error('Voice transcription failed');
        }

        return response.json();
    }

    /** Get voice engine status */
    async getVoiceStatus(): Promise<{ available: boolean; engine: string; models: string[] }> {
        return this.request<{ available: boolean; engine: string; models: string[] }>('/voice/status');
    }
}

export default OpenCodeExternal;