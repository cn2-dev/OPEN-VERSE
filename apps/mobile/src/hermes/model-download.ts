/**
 * OPEN-VERSE Mobile - Model Download Manager
 *
 * Downloads GGUF models on first launch after Google sign-in.
 * Models are stored in the app's private external files dir and are NOT
 * committed to git. Separate from hermes-agent/ desktop code.
 */

import * as RNFS from '@dr.pogodin/react-native-fs'

const MODEL_CATALOG: Record<string, { url: string; sizeMB: number }> = {
  'llama-3.2-3b-instruct.Q4_K_M.gguf': {
    url: 'https://open-verse.go-live.me/models/llama-3.2-3b-instruct.Q4_K_M.gguf',
    sizeMB: 1900,
  },
  'llama-3.2-1b-instruct.Q4_K_M.gguf': {
    url: 'https://open-verse.go-live.me/models/llama-3.2-1b-instruct.Q4_K_M.gguf',
    sizeMB: 700,
  },
}

export type ModelDownloadProgress = {
  model: string
  total: number
  received: number
  percent: number
}

export class OpenverseModelDownload {
  private downloadDir: string

  constructor() {
    // On Android, use ExternalDirectoryPath for model storage (large files)
    this.downloadDir = `${RNFS.ExternalDirectoryPath}/openverse/models`
  }

  async ensureDir(): Promise<void> {
    const exists = await RNFS.exists(this.downloadDir)
    if (!exists) {
      await RNFS.mkdir(this.downloadDir)
    }
  }

  async modelPath(model: string): Promise<string> {
    await this.ensureDir()
    return `${this.downloadDir}/${model}`
  }

  async modelExists(model: string): Promise<boolean> {
    const path = await this.modelPath(model)
    return RNFS.exists(path)
  }

  async download(
    model: string,
    onProgress?: (p: ModelDownloadProgress) => void
  ): Promise<string> {
    await this.ensureDir()
    const entry = MODEL_CATALOG[model]
    if (!entry) {
      throw new Error(`Unknown model: ${model}`)
    }

    const dest = await this.modelPath(model)

    // Skip if already downloaded
    if (await RNFS.exists(dest)) {
      return dest
    }

    const downloadJob = RNFS.downloadFile({
      fromUrl: entry.url,
      toFile: dest,
      background: true,
      begin: () => {
        /* connection established */
      },
      progress: (data) => {
        if (onProgress) {
          onProgress({
            model,
            total: data.contentLength,
            received: data.bytesWritten,
            percent: (data.bytesWritten / data.contentLength) * 100,
          })
        }
      },
    })

    const result = await downloadJob.promise

    if (result.statusCode < 200 || result.statusCode >= 300) {
      throw new Error(
        `Model download failed with HTTP ${result.statusCode}`
      )
    }

    return dest
  }

  async listModels(): Promise<string[]> {
    await this.ensureDir()
    try {
      const items = await RNFS.readDir(this.downloadDir)
      return items.map((i) => i.name).filter((n) => n.endsWith('.gguf'))
    } catch {
      return []
    }
  }

  async deleteModel(model: string): Promise<void> {
    const path = await this.modelPath(model)
    if (await RNFS.exists(path)) {
      await RNFS.unlink(path)
    }
  }
}

export const openverseModelDownload = new OpenverseModelDownload()
