import Dexie, { type Table } from 'dexie'

type SettingRecord = {
  key: string
  value: string
  updatedAt: number
}

class SettingsDb extends Dexie {
  settings!: Table<SettingRecord, string>

  constructor(dbName: string) {
    super(dbName)
    this.version(1).stores({
      settings: 'key, updatedAt',
    })
  }
}

const getSettingsDbName = () =>
  import.meta.env.DEV ? 'tensorpaper-settings-dev' : 'tensorpaper-settings'

export const settingsDb = new SettingsDb(getSettingsDbName())
