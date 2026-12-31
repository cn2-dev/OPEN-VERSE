/**
 * OPEN-VERSE Mobile Local Agent Bridge
 *
 * React Native bridge to the embedded local agent runtime (CPython + llama.cpp).
 * Started after Google sign-in + model download. Runs entirely on-device — no
 * desktop gateway required for local agent execution.
 *
 * Separated from hermes-agent/ desktop code. All branding is OPEN-VERSE.
 */

import { NativeModules, Platform } from 'react-native'

const { OpenverseAgentModule } = NativeModules

export interface LocalAgentStatus {
  running: boolean
  modelLoaded: boolean
  pythonReady: boolean
  message: string
}

export interface StartAgentOptions {
  modelPath?: string
  nThreads?: number
  contextSize?: number
}

class HermesAgentBridge {
  private startPromise: Promise<void> | null = null

  /** Whether this build has the native local-agent module. */
  isAvailable(): boolean {
    return !!OpenverseAgentModule && Platform.OS === 'android'
  }

  /** Start the embedded local agent. Returns when Python + llama.cpp are ready. */
  async startLocalAgent(opts: StartAgentOptions = {}): Promise<LocalAgentStatus> {
    if (!this.isAvailable()) {
      return {
        running: false,
        modelLoaded: false,
        pythonReady: false,
        message: 'Local agent not available on this platform',
      }
    }

    if (this.startPromise) {
      await this.startPromise
    }

    this.startPromise = (async () => {
      try {
        const modelPath = opts.modelPath || 'default'
        const nThreads = opts.nThreads ?? 4
        const contextSize = opts.contextSize ?? 2048

        await OpenverseAgentModule.startLocalAgent(modelPath, nThreads, contextSize)
      } catch (error) {
        console.error('[openverse] startLocalAgent failed:', error)
        throw error
      }
    })()

    await this.startPromise

    return this.getStatus()
  }

  /** Stop the local agent and release the model. */
  async stopLocalAgent(): Promise<void> {
    if (!this.isAvailable()) return
    await OpenverseAgentModule.stopLocalAgent()
    this.startPromise = null
  }

  /** Get current agent status. */
  async getStatus(): Promise<LocalAgentStatus> {
    if (!this.isAvailable()) {
      return {
        running: false,
        modelLoaded: false,
        pythonReady: false,
        message: 'Local agent not available',
      }
    }

    const status = await OpenverseAgentModule.getAgentStatus()
    return {
      running: status.running === true || status.running === 1,
      modelLoaded: status.modelLoaded === true || status.modelLoaded === 1,
      pythonReady: status.pythonReady === true || status.pythonReady === 1,
      message: status.message ?? '',
    }
  }

  /** Run a prompt through the local agent. Returns the generated text. */
  async runAgent(prompt: string): Promise<string> {
    if (!this.isAvailable()) {
      throw new Error('Local agent not available on this platform')
    }

    const status = await this.getStatus()
    if (!status.running || !status.pythonReady) {
      throw new Error('Local agent is not running. Call startLocalAgent first.')
    }

    return OpenverseAgentModule.runAgent(prompt)
  }
}

export const hermesAgentBridge = new HermesAgentBridge()
