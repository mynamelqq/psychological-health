'use client'

import { motion } from 'framer-motion'

export default function PetBackground() {
  // 直接使用固定的猫狗 SVG，不再随机，避免水合不一致
  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
      {/* 主宠物背景图（固定猫咪） */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ 
          opacity: 1,
          // 移除随机 rotate，改为固定轻微浮动
          y: [0, -5, 0],
        }}
        transition={{ 
          duration: 3,
          repeat: Infinity,
          repeatType: 'reverse',
        }}
        className="absolute top-20 right-20 w-[300px] h-[300px] md:w-[400px] md:h-[400px] opacity-30 dark:opacity-15"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#F8E1D1">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8 0-.29.02-.58.05-.86 2.36-1.05 4.23-2.98 5.21-5.37C11.07 8.33 14.05 10 17.42 10c.78 0 1.53-.09 2.25-.26.21.71.33 1.47.33 2.26 0 4.41-3.59 8-8 8z"/>
          <circle cx="8.5" cy="11.5" r="1.5"/>
          <circle cx="15.5" cy="11.5" r="1.5"/>
          <path d="M12 6.75c-1.24 0-2.25 1.01-2.25 2.25s1.01 2.25 2.25 2.25 2.25-1.01 2.25-2.25S13.24 6.75 12 6.75zm0 3c-.41 0-.75-.34-.75-.75s.34-.75.75-.75.75.34.75.75-.34.75-.75.75z"/>
        </svg>
      </motion.div>

      {/* 左侧小宠物（固定狗狗） */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1, duration: 1 }}
        className="absolute bottom-20 left-10 w-[120px] h-[120px] md:w-[180px] md:h-[180px] opacity-25 dark:opacity-10"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#F5D5C0">
          <path d="M18.5 18.5l1.41-1.41-4.88-4.88-3.59 3.59-1.41-1.41 5-5 6.41 6.41zM12 5c-3.87 0-7 3.13-7 7h2c0-2.76 2.24-5 5-5s5 2.24 5 5h2c0-3.87-3.13-7-7-7zm-1.59 9.88L6.41 8.66l-.71.71 4.88 4.88 3.59-3.59.71.71-4.3 4.3z"/>
          <circle cx="8.5" cy="10.5" r="1.5"/>
          <circle cx="15.5" cy="10.5" r="1.5"/>
          <path d="M17.5 14.5c0 2.76-2.24 5-5 5s-5-2.24-5-5h2c0 1.66 1.34 3 3 3s3-1.34 3-3h2z"/>
        </svg>
      </motion.div>
    </div>
  )
}