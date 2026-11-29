import {
  isDirectoryPickerSupported,
  pickRootDirectory,
  scanProjectBundles,
  type DirectoryHandleLike,
  type DirectoryScanResult,
} from './directory'
import { loadRootDirectory, saveRootDirectory } from './settings'

/**
 * 目录能力的端口。
 *
 * 生产环境使用浏览器 File System Access API；
 * 界面测试可以注入内存实现，避免依赖真实目录选择器。
 */
export interface DirectoryPort {
  supported(): boolean
  pickRoot(): Promise<DirectoryHandleLike | null>
  loadRoot(): Promise<DirectoryHandleLike | null>
  saveRoot(handle: DirectoryHandleLike | null): Promise<void>
  scan(root: DirectoryHandleLike): Promise<DirectoryScanResult>
  queryPermission(root: DirectoryHandleLike): Promise<PermissionState>
  requestPermission(root: DirectoryHandleLike): Promise<PermissionState>
}

/** 浏览器原生目录能力 */
export const nativeDirectoryPort: DirectoryPort = {
  supported: isDirectoryPickerSupported,
  pickRoot: pickRootDirectory,
  loadRoot: loadRootDirectory,
  saveRoot: saveRootDirectory,
  scan: scanProjectBundles,
  queryPermission: async (root) =>
    root.queryPermission ? root.queryPermission({ mode: 'readwrite' }) : 'denied',
  requestPermission: async (root) =>
    root.requestPermission ? root.requestPermission({ mode: 'readwrite' }) : 'denied',
}
