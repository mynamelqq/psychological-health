'use client'

import { motion } from 'framer-motion'
import Button from '@/components/ui/Button'

interface SafetyModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function SafetyModal({ isOpen, onClose }: SafetyModalProps) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="bg-white rounded-card p-6 max-w-md w-full"
      >
        <h3 className="text-xl font-bold text-red-500 mb-4">温馨提示</h3>
        <p className="text-gray-600 mb-6">
          我注意到你输入的内容包含危险倾向，如果你正处于情绪低谷，请一定不要放弃自己，立刻联系心理援助热线获得专业帮助：
        </p>
        <p className="text-center text-2xl font-bold text-red-500 mb-6">400-161-9995</p>
        <Button
          onClick={onClose}
          className="w-full bg-text-secondary text-white py-3 rounded-lg"
        >
          我知道了
        </Button>
      </motion.div>
    </div>
  )
}