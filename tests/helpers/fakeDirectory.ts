import type {
  DirectoryHandleLike,
  FileHandleLike,
  WritableLike,
} from '@/data/directory'

/** 内存文件句柄，用于验证目录读写逻辑 */
export class FakeFileHandle implements FileHandleLike {
  readonly kind = 'file' as const
  content = ''

  constructor(readonly name: string) {}

  async getFile(): Promise<File> {
    return new File([this.content], this.name, { type: 'application/json' })
  }

  async createWritable(): Promise<WritableLike> {
    let buffer = ''
    return {
      write: async (data) => {
        if (typeof data === 'string') {
          buffer += data
        } else if (data instanceof Blob) {
          buffer += await data.text()
        } else {
          buffer += new TextDecoder().decode(data)
        }
      },
      close: async () => {
        this.content = buffer
      },
    }
  }
}

/** 内存目录句柄，模拟 File System Access API 的最小行为 */
export class FakeDirectoryHandle implements DirectoryHandleLike {
  readonly kind = 'directory' as const
  readonly children = new Map<string, FakeDirectoryHandle | FakeFileHandle>()
  permission: PermissionState = 'granted'

  constructor(readonly name: string) {}

  async *values(): AsyncIterableIterator<DirectoryHandleLike | FileHandleLike> {
    for (const child of this.children.values()) yield child
  }

  async getDirectoryHandle(
    name: string,
    options: { create?: boolean } = {},
  ): Promise<DirectoryHandleLike> {
    const existing = this.children.get(name)
    if (existing instanceof FakeDirectoryHandle) return existing
    if (!options.create) throw new Error(`目录不存在：${name}`)
    const directory = new FakeDirectoryHandle(name)
    this.children.set(name, directory)
    return directory
  }

  async getFileHandle(name: string, options: { create?: boolean } = {}): Promise<FileHandleLike> {
    const existing = this.children.get(name)
    if (existing instanceof FakeFileHandle) return existing
    if (!options.create) throw new Error(`文件不存在：${name}`)
    const file = new FakeFileHandle(name)
    this.children.set(name, file)
    return file
  }

  async removeEntry(name: string): Promise<void> {
    this.children.delete(name)
  }

  async queryPermission(): Promise<PermissionState> {
    return this.permission
  }

  async requestPermission(): Promise<PermissionState> {
    return this.permission
  }
}
