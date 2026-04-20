'use client'

import { motion } from 'framer-motion'

interface FloatBubbleProps {
  activeTab: string;
  text?: string; // 新增自定义文本
}

export default function FloatBubble({ activeTab, text }: FloatBubbleProps) {
  // 默认提示文本
  const defaultText = {
    'email-login': '欢迎回到智绘心晴，我很想念你。',
    'email-register': '欢迎加入智绘心晴，我是你的心灵伙伴。',
    'phone-login': '用手机号快速登录，开启心灵对话。',
    'phone-register': '注册新账号，开启你的心灵疗愈之旅。',
    login: '欢迎回到智绘心晴，我很想念你。',
    register: '欢迎加入智绘心晴，我是你的心灵伙伴。',
  };

  const content = text || defaultText[activeTab as keyof typeof defaultText] || defaultText['login'];

  return (
    <motion.div
      initial={{ opacity: 0, y: -30, scale: 0.9 }}
      animate={{ 
        opacity: 1, 
        y: -50, 
        scale: 1,
        transition: { duration: 0.3, type: 'spring', stiffness: 300 }
      }}
      whileHover={{ scale: 1.05 }}
      className="absolute top-1/4 z-10 bg-primary px-6 py-3 rounded-bubble shadow-soft"
    >
      <p className="text-text-secondary font-medium">{content}</p>
      <div className="absolute bottom-[-8px] left-1/2 -translate-x-1/2 w-0 h-0 border-l-8 border-r-8 border-t-8 border-l-transparent border-r-transparent border-t-primary"></div>
    </motion.div>
  )
}