import { promises as fs } from 'node:fs'
import path from 'node:path'
import { safeStorage } from 'electron'

type StoredSecrets = {
  openAiApiKey?: string
}

const SECRET_FILE_NAME = 'desktop-secrets.json'
const encodeSecret = (value: string) => safeStorage.encryptString(value).toString('base64')
const decodeSecret = (value: string) => safeStorage.decryptString(Buffer.from(value, 'base64'))

export class SecureStore {
  private readonly filePath: string
  private memorySecrets: StoredSecrets = {}

  constructor(userDataPath: string) {
    this.filePath = path.join(userDataPath, SECRET_FILE_NAME)
  }

  private async readStoredSecrets() {
    try {
      return JSON.parse(await fs.readFile(this.filePath, 'utf8')) as StoredSecrets
    } catch {
      return {}
    }
  }

  private async writeStoredSecrets(value: StoredSecrets) {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true })
    await fs.writeFile(this.filePath, JSON.stringify(value, null, 2), 'utf8')
  }

  async hasOpenAiApiKey() {
    if (!safeStorage.isEncryptionAvailable()) {
      return Boolean(this.memorySecrets.openAiApiKey)
    }
    const stored = await this.readStoredSecrets()
    return typeof stored.openAiApiKey === 'string' && stored.openAiApiKey.length > 0
  }

  async getOpenAiApiKey() {
    if (!safeStorage.isEncryptionAvailable()) {
      return this.memorySecrets.openAiApiKey ?? null
    }
    const stored = await this.readStoredSecrets()
    if (!stored.openAiApiKey) return null
    try {
      return decodeSecret(stored.openAiApiKey)
    } catch {
      return null
    }
  }

  async setOpenAiApiKey(apiKey: string) {
    const normalized = apiKey.trim()
    if (!normalized) throw new Error('OpenAI API key is required.')

    if (!safeStorage.isEncryptionAvailable()) {
      this.memorySecrets.openAiApiKey = normalized
      return { persisted: false }
    }

    const stored = await this.readStoredSecrets()
    stored.openAiApiKey = encodeSecret(normalized)
    await this.writeStoredSecrets(stored)
    return { persisted: true }
  }

  async clearOpenAiApiKey() {
    this.memorySecrets.openAiApiKey = undefined
    if (!safeStorage.isEncryptionAvailable()) return

    const stored = await this.readStoredSecrets()
    delete stored.openAiApiKey
    await this.writeStoredSecrets(stored)
  }
}
