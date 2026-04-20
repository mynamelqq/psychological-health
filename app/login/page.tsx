// app/login/page.tsx
'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'

export default function LoginPage() {
  const [activeTab, setActiveTab] = useState('emailLogin')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  const handleLogin = async () => {
    if (!password) {
      alert('请输入密码')
      return
    }
    
    setLoading(true)
    try {
      let result;
      
      if (activeTab === 'emailLogin') {
        if (!email) {
          alert('请输入邮箱')
          setLoading(false)
          return
        }
        result = await signIn('credentials', {
          email,
          password,
          redirect: false,
        })
      } else if (activeTab === 'phoneLogin') {
        if (!phone) {
          alert('请输入手机号')
          setLoading(false)
          return
        }
        result = await signIn('credentials', {
          phone,
          password,
          redirect: false,
        })
      }

      if (result?.ok) {
        router.push('/')
      } else {
        console.error('登录失败详情:', result)
        alert('登录失败，请检查账号和密码')
      }
    } catch (error) {
      console.error('登录错误:', error)
      alert('登录失败，请重试')
    } finally {
      setLoading(false)
    }
  }

  const handleRegister = async () => {
    if (!password || password.length < 6) {
      alert('密码长度至少为6位')
      return
    }

    setLoading(true)
    try {
      let registerData;
      
      if (activeTab === 'emailRegister') {
        if (!email) {
          alert('请输入邮箱')
          setLoading(false)
          return
        }
        registerData = {
          email,
          password,
          name,
          type: 'email'
        }
      } else if (activeTab === 'phoneRegister') {
        if (!phone) {
          alert('请输入手机号')
          setLoading(false)
          return
        }
        registerData = {
          phone,
          password,
          name,
          type: 'phone'
        }
      }

      const response = await fetch('/api/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(registerData),
      })

      const data = await response.json()

      if (response.ok) {
        alert('注册成功！请登录')
        // 切换到对应的登录标签
        if (activeTab === 'emailRegister') {
          setActiveTab('emailLogin')
          setEmail('')
        } else {
          setActiveTab('phoneLogin')
          setPhone('')
        }
        setPassword('')
        setName('')
      } else {
        alert(data.error || '注册失败')
      }
    } catch (error) {
      console.error('注册错误:', error)
      alert('注册失败，请重试')
    } finally {
      setLoading(false)
    }
  }

  const renderForm = () => {
    const isLogin = activeTab.includes('Login')
    const isEmail = activeTab.includes('email')
    
    return (
      <div className="space-y-4">
        {isEmail ? (
          <input
            type="email"
            placeholder="请输入你的邮箱"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-3 bg-[#fff9f0] rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#f9e0c7]"
          />
        ) : (
          <input
            type="tel"
            placeholder="请输入手机号"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-4 py-3 bg-[#fff9f0] rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#f9e0c7]"
          />
        )}
        
        {!isLogin && (
          <input
            type="text"
            placeholder="昵称（选填）"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-4 py-3 bg-[#fff9f0] rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#f9e0c7]"
          />
        )}
        
        <input
          type="password"
          placeholder="请输入密码（至少6位）"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full px-4 py-3 bg-[#fff9f0] rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#f9e0c7]"
        />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#fff9f0] flex flex-col items-center justify-center">
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-6 bg-[#f9e0c7] text-[#9a7b69] px-6 py-3 rounded-2xl"
      >
        欢迎回到智绘心晴，我很想念你。
      </motion.div>

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-2xl shadow-lg w-full max-w-md p-6"
      >
        <div className="flex justify-between mb-6 border-b border-gray-200">
          {[
            { id: 'emailLogin', label: '邮箱登录' },
            { id: 'emailRegister', label: '邮箱注册' },
            { id: 'phoneLogin', label: '手机登录' },
            { id: 'phoneRegister', label: '手机注册' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id)
                setEmail('')
                setPhone('')
                setPassword('')
                setName('')
              }}
              className={`pb-3 px-2 text-sm font-medium ${
                activeTab === tab.id
                  ? 'text-[#9a7b69] border-b-2 border-[#9a7b69]'
                  : 'text-gray-500'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {renderForm()}

        <button
          onClick={activeTab.includes('Login') ? handleLogin : handleRegister}
          disabled={loading}
          className="w-full mt-6 py-3 bg-[#9a7b69] text-white rounded-lg hover:bg-[#8a6f64] transition-colors disabled:opacity-70"
        >
          {loading 
            ? (activeTab.includes('Login') ? '登录中...' : '注册中...') 
            : (activeTab.includes('Login') ? '立即登录' : '立即注册')}
        </button>
      </motion.div>
    </div>
  )
}
