import type { InstallPrompt } from '../../sockets/InstallPrompt.ts'
import { canPromptInstall, promptInstall, subscribeInstallPrompt } from './installPrompt.ts'

export const browserInstallPrompt: InstallPrompt = {
  canPrompt: canPromptInstall,
  prompt: promptInstall,
  subscribe: subscribeInstallPrompt,
}
