// @/components/settings/SettingsPanel.tsx
import { motion } from 'framer-motion'
import { useSession } from 'next-auth/react'

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onToggleDarkMode: () => void;
  isDarkMode: boolean;
  notificationsEnabled: boolean;
  onToggleNotifications: () => void;
  autoSaveEnabled: boolean;
  onToggleAutoSave: () => void;
  typewriterEffectEnabled: boolean;
  onToggleTypewriterEffect: () => void;
  morningCheckinEnabled: boolean;
  onToggleMorningCheckin: () => void;
  nightCheckinEnabled: boolean;
  onToggleNightCheckin: () => void;
  checkinStatusText: string;
  onLogout: () => void;
}

export default function SettingsPanel({
  isOpen,
  onClose,
  onToggleDarkMode,
  isDarkMode,
  notificationsEnabled,
  onToggleNotifications,
  autoSaveEnabled,
  onToggleAutoSave,
  typewriterEffectEnabled,
  onToggleTypewriterEffect,
  morningCheckinEnabled,
  onToggleMorningCheckin,
  nightCheckinEnabled,
  onToggleNightCheckin,
  checkinStatusText,
  onLogout
}: SettingsPanelProps) {
  const { data: session } = useSession()

  return (
    <motion.div
      initial={{ opacity: 0, x: '100%' }}
      animate={{ opacity: isOpen ? 1 : 0, x: isOpen ? 0 : '100%' }}
      transition={{ duration: 0.3 }}
      className={`fixed inset-y-0 right-0 w-[400px] bg-[#fff9f0] dark:bg-[#16213e] shadow-2xl z-50 rounded-l-2xl ${
        isOpen ? 'block' : 'hidden'
      }`}
    >
      <div className="flex justify-between items-center p-4 border-b border-gray-200 dark:border-gray-700">
        <h2 className="text-xl font-bold text-[#9a7b69] dark:text-[#e0e0e0]">设置中心</h2>
        <button onClick={onClose} className="text-gray-500 dark:text-gray-400 text-xl">✕</button>
      </div>

      <div className="p-4">
        {/* 用户信息 */}
        <div className="flex items-center gap-4 mb-6">
          <div className="w-12 h-12 bg-[#f9e0c7] rounded-full flex items-center justify-center text-[#9a7b69] font-bold">
            {session?.user?.name ? session.user.name[0] : '3'}
          </div>
          <div>
            <p className="font-medium text-[#9a7b69] dark:text-[#e0e0e0]">
              {session?.user?.name || '3459591522'}
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {session?.user?.email || '3459591522@qq.com'}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {/* 深色模式 */}
          <div className="flex items-center justify-between p-3 bg-white dark:bg-[#1a1a2e] rounded-lg">
            <div>
              <p className="font-medium text-[#9a7b69] dark:text-[#e0e0e0]">深色模式</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">切换浅色/深色主题</p>
            </div>
            <button
              onClick={onToggleDarkMode}
              className={`w-12 h-6 rounded-full relative transition-colors ${
                isDarkMode ? 'bg-[#4285f4]' : 'bg-gray-300'
              }`}
            >
              <motion.div
                animate={{ x: isDarkMode ? 24 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                className="w-5 h-5 bg-white rounded-full absolute top-0.5 left-0.5 shadow-sm"
              />
            </button>
          </div>

          {/* 消息通知 */}
          <div className="flex items-center justify-between p-3 bg-white dark:bg-[#1a1a2e] rounded-lg">
            <div>
              <p className="font-medium text-[#9a7b69] dark:text-[#e0e0e0]">消息通知</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">接收新消息提醒</p>
            </div>
            <button
              onClick={onToggleNotifications}
              className={`w-12 h-6 rounded-full relative transition-colors ${
                notificationsEnabled ? 'bg-[#4285f4]' : 'bg-gray-300'
              }`}
            >
              <motion.div
                animate={{ x: notificationsEnabled ? 24 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                className="w-5 h-5 bg-white rounded-full absolute top-0.5 left-0.5 shadow-sm"
              />
            </button>
          </div>

          {/* 自动保存日记 */}
          <div className="flex items-center justify-between p-3 bg-white dark:bg-[#1a1a2e] rounded-lg">
            <div>
              <p className="font-medium text-[#9a7b69] dark:text-[#e0e0e0]">自动保存日记</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">聊天内容自动保存到本地</p>
            </div>
            <button
              onClick={onToggleAutoSave}
              className={`w-12 h-6 rounded-full relative transition-colors ${
                autoSaveEnabled ? 'bg-[#4285f4]' : 'bg-gray-300'
              }`}
            >
              <motion.div
                animate={{ x: autoSaveEnabled ? 24 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                className="w-5 h-5 bg-white rounded-full absolute top-0.5 left-0.5 shadow-sm"
              />
            </button>
          </div>

          {/* 打字机效果 */}
          <div className="flex items-center justify-between p-3 bg-white dark:bg-[#1a1a2e] rounded-lg">
            <div>
              <p className="font-medium text-[#9a7b69] dark:text-[#e0e0e0]">打字机效果</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">AI回复启用逐字显示效果</p>
            </div>
            <button
              onClick={onToggleTypewriterEffect}
              className={`w-12 h-6 rounded-full relative transition-colors ${
                typewriterEffectEnabled ? 'bg-[#4285f4]' : 'bg-gray-300'
              }`}
            >
              <motion.div
                animate={{ x: typewriterEffectEnabled ? 24 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                className="w-5 h-5 bg-white rounded-full absolute top-0.5 left-0.5 shadow-sm"
              />
            </button>
          </div>

          <div className="rounded-lg bg-white p-3 dark:bg-[#1a1a2e]">
            <div className="mb-3">
              <p className="font-medium text-[#9a7b69] dark:text-[#e0e0e0]">晨晚打卡提醒</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">{checkinStatusText}</p>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#9a7b69] dark:text-[#e0e0e0]">早安推送</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">每天 08:00 询问晨间状态</p>
                </div>
                <button
                  onClick={onToggleMorningCheckin}
                  className={`w-12 h-6 rounded-full relative transition-colors ${
                    morningCheckinEnabled ? 'bg-[#4285f4]' : 'bg-gray-300'
                  }`}
                >
                  <motion.div
                    animate={{ x: morningCheckinEnabled ? 24 : 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                    className="w-5 h-5 bg-white rounded-full absolute top-0.5 left-0.5 shadow-sm"
                  />
                </button>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#9a7b69] dark:text-[#e0e0e0]">晚安打分</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">每天 22:00 记录整体情绪和关键事件</p>
                </div>
                <button
                  onClick={onToggleNightCheckin}
                  className={`w-12 h-6 rounded-full relative transition-colors ${
                    nightCheckinEnabled ? 'bg-[#4285f4]' : 'bg-gray-300'
                  }`}
                >
                  <motion.div
                    animate={{ x: nightCheckinEnabled ? 24 : 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                    className="w-5 h-5 bg-white rounded-full absolute top-0.5 left-0.5 shadow-sm"
                  />
                </button>
              </div>
            </div>
          </div>

          {/* 退出登录 */}
          <div className="flex items-center justify-between p-3 bg-white dark:bg-[#1a1a2e] rounded-lg">
            <div>
              <p className="font-medium text-[#9a7b69] dark:text-[#e0e0e0]">退出登录</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">安全退出当前账号</p>
            </div>
            <button
              onClick={onLogout}
              className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors"
            >
              退出登录
            </button>
          </div>
        </div>

        <div className="mt-8 text-center text-xs text-gray-400">
          智绘心晴 v1.0.0
        </div>
      </div>
    </motion.div>
  )
}
