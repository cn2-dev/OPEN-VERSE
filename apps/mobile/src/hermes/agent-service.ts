/**
 * OPEN-VERSE Local Agent Service
 *
 * Manages the local agent lifecycle: starts after Google sign-in (with model
 * downloaded), stops on sign-out, and exposes runAgent to UI components.
 *
 * This is a React Native service layer — it does not touch hermes-agent/
 * desktop code.
 */

import { hermesAgentBridge } from './bridge/HermesAgentBridge'

export type AgentEvent =
  | { type: 'AGENT_STARTED' }
  | { type: 'AGENT_STOPPED' }
  | { type: 'AGENT_ERROR'; error: string }
  | { type: 'AGENT_MODEL_DOWNLOADING'; progress: number }
  | { type: 'AGENT_MODEL_READY' }

type AgentListener = (event: AgentEvent) => void

export class OpenverseAgentService {
  private listeners = new Set<AgentListener>()
  private startRequested = false

  addListener(listener: AgentListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private emit(event: AgentEvent) {
    this.listeners.forEach((l) => l(event))
  }

  /**
   * Call once after Google sign-in + model download.
   * `modelPath` is the local path to the GGUF model file.
   */
  async initializeAfterSignIn(modelPath?: string): Promise<void> {
    if (!hermesAgentBridge.isAvailable()) {
      this.emit({ type: 'AGENT_ERROR', error: 'Local agent not available on this platform' })
      return
    }

    if (this.startRequested) return
    this.startRequested = true

    try {
      this.emit({ type: 'AGENT_MODEL_DOWNLOADING', progress: 0 })

      const status = await hermesAgentBridge.startLocalAgent({
        modelPath: modelPath || 'default',
        nThreads: 4,
        contextSize: 2048,
      })

      if (status.running && status.pythonReady) {
        this.emit({ type: 'AGENT_STARTED' })
      } else {
        this.emit({ type: 'AGENT_ERROR', error: status.message || 'Agent failed to start' })
      }
    } catch (error) {
      this.startRequested = false
      this.emit({
        type: 'AGENT_ERROR',
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  async shutdown(): Promise<void> {
    if (!this.startRequested) return
    try {
      await hermesAgentBridge.stopLocalAgent()
    } catch {
      // Ignore shutdown errors
    }
    this.startRequested = false
    this.emit({ type: 'AGENT_STOPPED' })
  }

  async runPrompt(prompt: string): Promise<string> {
    if (!this.startRequested) {
      throw new Error('Local agent not initialized. Sign in first.')
    }
    return hermesAgentBridge.runAgent(prompt)
  }

  async status() {
    return hermesAgentBridge.getStatus()
  }
}

export const openverseAgentService = new OpenverseAgentService()
