import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // 温馨淡雅的主色：奶油白+浅桃色
        primary: '#F9EBE0', 
        secondary: '#F8E1D1', 
        tertiary: '#F5D5C0', 
        text: {
          // 暖棕文字，保证可读性
          primary: '#4E342E', 
          secondary: '#8D6E63', 
        },
        bg: {
          // 基础背景：米白偏暖
          light: '#FFFAF0', 
          // 渐变背景：与主界面保持一致
          gradient: 'linear-gradient(135deg, #FFFAF0 0%, #F9EBE0 100%)',
        }
      },
      borderRadius: {
        'bubble': '1.5rem',
        'card': '2rem',
      },
      boxShadow: {
        // 柔和阴影，适配温馨风格
        'soft': '0 4px 20px rgba(245, 215, 192, 0.15)', 
      }
    },
  },
  plugins: [],
}

export default config