'use client'

import { motion } from 'framer-motion'

interface EmotionToolbarProps {
  onEmotionClick: (text: string) => void
}

// 情绪快捷标签配置
const emotionTags = [
  { text: '我感到焦虑', color: 'bg-primary' },
  { text: '想找人聊聊', color: 'bg-secondary' },
  { text: '做个冥想', color: 'bg-tertiary' }
]

export default function EmotionToolbar({ onEmotionClick }: EmotionToolbarProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="flex gap-3 mb-2 overflow-x-auto pb-2"
    >
      {emotionTags.map((tag, index) => (
        <button
          key={index}
          onClick={() => onEmotionClick(tag.text)}
          className={`${tag.color} text-text-secondary px-4 py-2 rounded-full text-sm font-medium hover:opacity-80 transition-opacity whitespace-nowrap`}
        >
          {tag.text}
        </button>
      ))}
    </motion.div>
  )
}