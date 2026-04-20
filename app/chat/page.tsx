// app/chat/page.tsx
'use client'

import Link from 'next/link'
import { useState, useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { signOut, useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import SettingsPanel from '@/components/settings/SettingsPanel'
import WeatherWidget from '@/components/weather/WeatherWidget'

// 类型定义
interface Message {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  timestamp: number;
  type: 'text' | 'image' | 'file';
  mode?: ChatMode;
  toolTraces?: ToolTrace[];
  actionCard?: SupportActionCard | null;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
}

interface DiaryEntry {
  id: string;
  timestamp: number;
  weather: string;
  location: string;
  messages: Message[];
}

interface SensedState {
  mood: string;
  riskLevel: 'low' | 'medium' | 'high';
  stressors: string[];
  trend: string;
  reason: string;
}

interface InterventionDecision {
  type: 'none' | 'breathing_guide' | 'gentle_grounding' | 'reflective_prompt' | 'safety_check';
  shouldInject: boolean;
  prompt: string;
  reason: string;
}

type ChatMode = 'vent' | 'support';

interface ToolTrace {
  name: string;
  args: Record<string, unknown>;
  result: string;
}

interface SupportActionCard {
  id: number;
  title: string;
  summary: string;
  steps: string[];
}

type CheckinKind = 'morning' | 'night';
type CheckinMode = 'active' | 'reduced' | 'stopped';
type CheckinStatus = 'pending' | 'completed' | 'missed' | 'declined';

interface CheckinPreference {
  morning_enabled: number;
  night_enabled: number;
  morning_mode: CheckinMode;
  night_mode: CheckinMode;
  morning_missed_streak: number;
  night_missed_streak: number;
}

interface CheckinLog {
  id: number;
  kind: CheckinKind;
  scheduled_date: string;
  scheduled_at: string;
  status: CheckinStatus;
  score: number | null;
  event_type: string | null;
  note: string | null;
}

type SmallJoySource = 'manual' | 'system_recommended';

// 格式化文件大小
const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

const fileToDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsDataURL(file);
  })

const toRenderableText = (value: unknown): string => {
  if (typeof value === 'string') {
    return value
  }

  if (value == null) {
    return ''
  }

  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

const MarkdownBubble = ({ content }: { content: string }) => (
  <div className="prose prose-sm max-w-none prose-p:my-2 prose-ul:my-2 prose-ol:my-2 prose-headings:my-3 dark:prose-invert">
    <ReactMarkdown remarkPlugins={[remarkGfm]}>
      {toRenderableText(content)}
    </ReactMarkdown>
  </div>
)

const updateAssistantDraft = (messages: Message[], draftId: string, patch: Partial<Message>) =>
  messages.map((message) => (message.id === draftId ? { ...message, ...patch } : message))

const nightEventOptions = [
  { id: 'work', label: '工作/学习' },
  { id: 'family', label: '家庭' },
  { id: 'relationship', label: '关系' },
  { id: 'health', label: '健康' },
  { id: 'rest', label: '休息' },
  { id: 'other', label: '其他' },
]

// 日记侧边栏组件
const DiarySidebar = ({ 
  diaryList, 
  activeDiaryId, 
  onSelectDiary, 
  onDeleteDiary 
}: {
  diaryList: DiaryEntry[];
  activeDiaryId: string | null;
  onSelectDiary: (id: string) => void;
  onDeleteDiary: (id: string) => void;
}) => {
  return (
    <div className="overflow-y-auto h-[calc(100vh-120px)]">
      {diaryList.map((diary) => (
        <div 
          key={diary.id}
          className={`relative p-3 hover:bg-[#f9e0c7]/50 dark:hover:bg-[#2d2d44] cursor-pointer ${
            activeDiaryId === diary.id ? 'bg-[#f9e0c7]/50 dark:bg-[#2d2d44]' : ''
          }`}
          onClick={() => onSelectDiary(diary.id)}
        >
          <div className="text-sm text-[#9a7b69] dark:text-[#e0e0e0]">
            {new Date(diary.timestamp).toLocaleString('zh-CN', { 
              year: 'numeric', month: '2-digit', day: '2-digit', 
              hour: '2-digit', minute: '2-digit' 
            })}
          </div>
          <div className="text-xs text-[#8c8886] dark:text-[#b0b0b0]">
            {diary.weather} | {diary.location}
          </div>
          <button 
            className="absolute right-2 top-2 text-gray-400 hover:text-red-400"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteDiary(diary.id);
            }}
          >
            🗑️
          </button>
        </div>
      ))}
    </div>
  );
};

export default function ChatPage() {
  const starterPrompts = [
    '今天我感觉很开心',
    '我有点焦虑，不知道该怎么办',
    '这两天工作和睡眠都很乱，我一直很紧绷，晚上也睡不着',
  ]
  const safetyFlowPrompts = [
    '我想自杀',
    '我是安全的',
  ]
  const { data: session, status } = useSession()
  const router = useRouter()
  const [diaryList, setDiaryList] = useState<DiaryEntry[]>([])
  const [activeDiaryId, setActiveDiaryId] = useState<string | null>(null)
  const [inputValue, setInputValue] = useState('')
  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const [isDarkMode, setIsDarkMode] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [isLoadingDiaries, setIsLoadingDiaries] = useState(true)
  const [latestState, setLatestState] = useState<SensedState | null>(null)
  const [latestIntervention, setLatestIntervention] = useState<InterventionDecision | null>(null)
  const [chatMode, setChatMode] = useState<ChatMode>('vent')

  // 设置面板扩展状态
  const [notificationsEnabled, setNotificationsEnabled] = useState(true)
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(true)
  const [typewriterEffectEnabled, setTypewriterEffectEnabled] = useState(true)
  const [checkinPreference, setCheckinPreference] = useState<CheckinPreference | null>(null)
  const [activeCheckin, setActiveCheckin] = useState<CheckinLog | null>(null)
  const [recentCheckins, setRecentCheckins] = useState<CheckinLog[]>([])
  const [checkinScore, setCheckinScore] = useState<number>(3)
  const [checkinEventType, setCheckinEventType] = useState<string>('work')
  const [checkinNote, setCheckinNote] = useState('')
  const [isSubmittingCheckin, setIsSubmittingCheckin] = useState(false)
  const [shouldRecommendSmallJoy, setShouldRecommendSmallJoy] = useState(false)
  const [smallJoyDraft, setSmallJoyDraft] = useState('')
  const [isSavingSmallJoy, setIsSavingSmallJoy] = useState(false)
  const [showSmallJoyBox, setShowSmallJoyBox] = useState(false)

  // 文件上传状态
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const fetchCheckins = async () => {
    const response = await fetch('/api/checkins', { cache: 'no-store' })
    if (!response.ok) {
      throw new Error('获取打卡状态失败')
    }

    const result = await response.json()
    const data = result.data ?? {}
    setCheckinPreference(data.preference ?? null)
    setActiveCheckin(data.activeCheckin ?? null)
    setRecentCheckins(Array.isArray(data.logs) ? data.logs : [])
    setShouldRecommendSmallJoy(Boolean(data.recommendSmallJoy))
  }

  const fetchDiaries = async (): Promise<DiaryEntry[]> => {
    const response = await fetch('/api/diaries', { cache: 'no-store' })
    if (!response.ok) {
      throw new Error('获取日记列表失败')
    }

    const result = await response.json()
    return Array.isArray(result.data) ? result.data : []
  }

  const createDiary = async (payload: DiaryEntry): Promise<DiaryEntry> => {
    const response = await fetch('/api/diaries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      throw new Error('创建日记失败')
    }

    const result = await response.json()
    return result.data as DiaryEntry
  }

  const updateCheckinPreferences = async (payload: { morning_enabled?: boolean; night_enabled?: boolean }) => {
    const response = await fetch('/api/checkins', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'update_preferences',
        ...payload,
      }),
    })

    if (!response.ok) {
      throw new Error('更新打卡提醒失败')
    }

    const result = await response.json()
    const preference = result.data?.preference ?? null
    setCheckinPreference(preference)
    return preference as CheckinPreference | null
  }

  const saveSmallJoy = async (source: SmallJoySource) => {
    if (!smallJoyDraft.trim()) return

    setIsSavingSmallJoy(true)
    try {
      const response = await fetch('/api/small-joys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: smallJoyDraft,
          source,
        }),
      })

      if (!response.ok) {
        throw new Error('记录小确幸失败')
      }

      setSmallJoyDraft('')
      setShowSmallJoyBox(false)
      const result = await response.json()
      setShouldRecommendSmallJoy(Boolean(result.data?.recommended))
    } catch (error) {
      console.error('记录小确幸失败:', error)
    } finally {
      setIsSavingSmallJoy(false)
    }
  }

  const updateDiary = async (id: string, payload: Partial<DiaryEntry>) => {
    const response = await fetch(`/api/diaries/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      throw new Error('更新日记失败')
    }

    const result = await response.json()
    return result.data as DiaryEntry
  }

  const deleteDiaryById = async (id: string) => {
    const response = await fetch(`/api/diaries/${id}`, {
      method: 'DELETE',
    })

    if (!response.ok) {
      throw new Error('删除日记失败')
    }
  }

  // 获取真实天气的函数
  const fetchRealWeather = async (): Promise<{ weather: string; location: string }> => {
    try {
      const res = await fetch('/api/weather');
      const data = await res.json();
      console.log('获取到的天气数据:', data);
      if (data.location && data.location !== 'undefined') {
        return { weather: data.weather, location: data.location };
      }
    } catch (error) {
      console.error('获取天气失败:', error);
    }
    return { weather: '晴', location: '南京' };
  };

  // 当天气组件切换城市时，更新所有日记的天气
  const handleWeatherChange = (weather: string, location: string) => {
    console.log('天气变化，更新所有日记:', weather, location);
    
    setDiaryList(prevList => {
      const updatedList = prevList.map(diary => ({
        ...diary,
        weather: weather,
        location: location
      }));

      updatedList.forEach((diary) => {
        void updateDiary(diary.id, { weather, location }).catch((error) => {
          console.error(`更新日记 ${diary.id} 天气失败:`, error);
        });
      });

      return updatedList;
    });
  };

  // 强制修复所有日记的天气
  const forceFixAllDiariesWeather = async () => {
    console.log('开始强制修复日记天气...');
    const realWeather = await fetchRealWeather();
    console.log('当前真实天气:', realWeather);
    
    setDiaryList(prevList => {
      const updatedList = prevList.map(diary => ({
        ...diary,
        weather: realWeather.weather,
        location: realWeather.location
      }));

      updatedList.forEach((diary) => {
        void updateDiary(diary.id, {
          weather: realWeather.weather,
          location: realWeather.location
        }).catch((error) => {
          console.error(`修复日记 ${diary.id} 天气失败:`, error);
        });
      });

      console.log('已修复日记天气，新列表:', updatedList);
      return updatedList;
    });
  };

  // 监听明暗模式
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleModeChange = (e: MediaQueryListEvent) => setIsDarkMode(e.matches)
    setIsDarkMode(mediaQuery.matches)
    mediaQuery.addEventListener('change', handleModeChange)
    return () => mediaQuery.removeEventListener('change', handleModeChange)
  }, [])

  // 切换明暗模式
  const toggleDarkMode = () => {
    setIsDarkMode(!isDarkMode)
    document.documentElement.classList.toggle('dark')
  }

  // 切换消息通知
  const toggleNotifications = () => {
    setNotificationsEnabled(!notificationsEnabled)
  }

  // 切换自动保存
  const toggleAutoSave = () => {
    setAutoSaveEnabled(!autoSaveEnabled)
  }

  // 切换打字机效果
  const toggleTypewriterEffect = () => {
    setTypewriterEffectEnabled(!typewriterEffectEnabled)
  }

  const toggleMorningCheckin = async () => {
    const nextEnabled = !(checkinPreference?.morning_enabled === 1)
    const preference = await updateCheckinPreferences({ morning_enabled: nextEnabled })
    setCheckinPreference(preference)
    await fetchCheckins()
  }

  const toggleNightCheckin = async () => {
    const nextEnabled = !(checkinPreference?.night_enabled === 1)
    const preference = await updateCheckinPreferences({ night_enabled: nextEnabled })
    setCheckinPreference(preference)
    await fetchCheckins()
  }

  // 退出登录
  const handleLogout = () => {
    void signOut({ callbackUrl: '/login' })
  }

  // 初始化数据
  useEffect(() => {
    if (status === 'loading') {
      return
    }

    if (!session) {
      router.push('/login')
      return
    }

    const initData = async () => {
      setIsLoadingDiaries(true)

      try {
        let initialDiaries = await fetchDiaries()
        await fetchCheckins()

        if (initialDiaries.length === 0) {
          const realWeather = await fetchRealWeather()
          const createdDiary = await createDiary({
            id: Date.now().toString(),
            timestamp: Date.now(),
            weather: realWeather.weather,
            location: realWeather.location,
            messages: []
          })
          initialDiaries = [createdDiary]
        }

        setDiaryList(initialDiaries)
        setActiveDiaryId(initialDiaries[0]?.id || null)

        setTimeout(() => {
          void forceFixAllDiariesWeather()
        }, 1000)
      } catch (error) {
        console.error('初始化日记失败:', error)
        setDiaryList([])
        setActiveDiaryId(null)
      } finally {
        setIsLoadingDiaries(false)
      }
    }

    void initData()
    
    if (isDarkMode) document.documentElement.classList.add('dark');
  }, [session, status, router]);

  // 自动滚动
  useEffect(() => {
    if (messagesContainerRef.current && diaryList.length > 0) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight
    }
  }, [diaryList]);

  // 安全获取当前日记
  const activeDiary = diaryList.length > 0 
    ? diaryList.find(d => d.id === activeDiaryId) || diaryList[0]
    : null;

  useEffect(() => {
    if (!activeCheckin) {
      return
    }

    setCheckinScore(3)
    setCheckinEventType('work')
    setCheckinNote('')
  }, [activeCheckin?.id])

  const interventionCardVisible = Boolean(latestIntervention?.shouldInject);

  const checkinStatusText = checkinPreference
    ? [
        checkinPreference.morning_enabled === 1
          ? `早安:${checkinPreference.morning_mode === 'reduced' ? '已降频' : '开启'}`
          : '早安:关闭',
        checkinPreference.night_enabled === 1
          ? `晚安:${checkinPreference.night_mode === 'reduced' ? '已降频' : '开启'}`
          : '晚安:关闭',
      ].join(' / ')
    : '每天 08:00 和 22:00 站内提醒，连续 3 天未回应会自动降频。'

  const submitCheckin = async () => {
    if (!activeCheckin || !activeDiary) return

    setIsSubmittingCheckin(true)
    try {
      const response = await fetch('/api/checkins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit',
          diaryId: activeDiary.id,
          kind: activeCheckin.kind,
          score: checkinScore,
          eventType: activeCheckin.kind === 'night' ? checkinEventType : undefined,
          note: checkinNote,
        }),
      })

      if (!response.ok) {
        throw new Error('提交打卡失败')
      }

      const result = await response.json()
      setCheckinPreference(result.data?.preference ?? null)
      setActiveCheckin(result.data?.activeCheckin ?? null)
      setRecentCheckins(Array.isArray(result.data?.logs) ? result.data.logs : [])
    } catch (error) {
      console.error('提交打卡失败:', error)
    } finally {
      setIsSubmittingCheckin(false)
    }
  }

  const declineCheckin = async () => {
    if (!activeCheckin) return

    setIsSubmittingCheckin(true)
    try {
      const response = await fetch('/api/checkins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'decline',
          kind: activeCheckin.kind,
        }),
      })

      if (!response.ok) {
        throw new Error('关闭提醒失败')
      }

      const result = await response.json()
      setCheckinPreference(result.data?.preference ?? null)
      setActiveCheckin(result.data?.activeCheckin ?? null)
      setRecentCheckins(Array.isArray(result.data?.logs) ? result.data.logs : [])
    } catch (error) {
      console.error('关闭提醒失败:', error)
    } finally {
      setIsSubmittingCheckin(false)
    }
  }

  const triggerTestCheckin = async (kind: CheckinKind) => {
    setIsSubmittingCheckin(true)
    try {
      const response = await fetch('/api/checkins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test_prompt',
          kind,
        }),
      })

      if (!response.ok) {
        throw new Error('生成测试打卡失败')
      }

      const result = await response.json()
      setCheckinPreference(result.data?.preference ?? null)
      setActiveCheckin(result.data?.forcedCheckin ?? result.data?.activeCheckin ?? null)
      setRecentCheckins(Array.isArray(result.data?.logs) ? result.data.logs : [])
    } catch (error) {
      console.error('生成测试打卡失败:', error)
    } finally {
      setIsSubmittingCheckin(false)
    }
  }

  const interventionTitleMap: Record<InterventionDecision['type'], string> = {
    none: '继续陪伴',
    breathing_guide: '呼吸引导',
    gentle_grounding: '轻调节提示',
    reflective_prompt: '继续说一点也可以',
    safety_check: '先确认安全',
  };

  const interventionDescription = latestIntervention?.type === 'breathing_guide'
    ? '如果你现在有点焦虑，先别急着处理问题，先把呼吸慢下来。'
    : latestIntervention?.type === 'gentle_grounding'
    ? '先把注意力收回到当下，只做一个最小动作。'
    : latestIntervention?.type === 'reflective_prompt'
      ? '不用一次讲清全部，只说最卡住你的那一点。'
      : latestIntervention?.type === 'safety_check'
        ? '如果你现在不太安全，先联系现实中的人。'
        : '系统当前没有插入额外调节。';

  // 更新消息
  const updateDiaryMessages = (messages: Message[]) => {
    if (!activeDiary || !autoSaveEnabled) return;
    
    const updatedDiaries = diaryList.map(diary => 
      diary.id === activeDiaryId ? { ...diary, messages } : diary
    );
    setDiaryList(updatedDiaries);

    void updateDiary(activeDiary.id, { messages }).catch((error) => {
      console.error(`保存日记 ${activeDiary.id} 消息失败:`, error);
    });
  }

  // 文件选择处理
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);

    void fileToDataUrl(file)
      .then((dataUrl) => {
        setImagePreviewUrl(file.type.startsWith('image/') ? dataUrl : null);
      })
      .catch((error) => {
        console.error('生成附件预览失败:', error);
        setImagePreviewUrl(null);
      });
  };

  const cancelFileSelection = () => {
    setSelectedFile(null);
    setImagePreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // 打字机效果实现
  const typewriterEffect = async (content: string, baseMessages: Message[]) => {
    let displayedContent = '';
    const aiMessageId = (Date.now() + 1).toString();
    const aiMessageBase = {
      id: aiMessageId,
      role: 'assistant' as const,
      timestamp: Date.now(),
      type: 'text' as const,
    };

    updateDiaryMessages([...baseMessages, { ...aiMessageBase, content: '' }]);

    for (let i = 0; i < content.length; i++) {
      displayedContent += content[i];
      await new Promise(resolve => setTimeout(resolve, 50));
      updateDiaryMessages([...baseMessages, { ...aiMessageBase, content: displayedContent }]);
    }
  }

  // 发送消息
  const sendMessage = async (content: string = inputValue) => {
    if (!activeDiary) return;

    let newMessage: Message | null = null;
    const pendingFile = selectedFile;

    if (pendingFile) {
      const fileDataUrl = await fileToDataUrl(pendingFile);
      newMessage = {
        id: Date.now().toString(),
        content: fileDataUrl,
        role: 'user',
        timestamp: Date.now(),
        type: pendingFile.type.startsWith('image/') ? 'image' : 'file',
        fileName: pendingFile.name,
        fileSize: pendingFile.size,
        mimeType: pendingFile.type || 'application/octet-stream'
      };
      cancelFileSelection();
    } else if (content.trim()) {
      newMessage = {
        id: Date.now().toString(),
        content: content,
        role: 'user',
        timestamp: Date.now(),
        type: 'text'
      };
      setInputValue('');
    }

    if (!newMessage) return;

    const updatedMessages = [...activeDiary.messages, newMessage];
    updateDiaryMessages(updatedMessages);

    try {
      const response = await fetch('/api/local-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          diaryId: activeDiary.id,
          content: content,
          isFile: !!pendingFile,
          fileName: pendingFile?.name || '',
          messages: updatedMessages,
          mode: chatMode,
        })
      });

      if (!response.body) {
        throw new Error('响应不支持流式读取');
      }

      const assistantId = (Date.now() + 1).toString();
      const assistantPayload: Message = {
        id: assistantId,
        content: '',
        role: 'assistant',
        timestamp: Date.now(),
        type: 'text',
        mode: chatMode,
        toolTraces: [],
        actionCard: null,
      };
      updateDiaryMessages([...updatedMessages, assistantPayload]);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let draftMessages = [...updatedMessages, assistantPayload];

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const lines = frame.split('\n');
          const eventLine = lines.find((line) => line.startsWith('event:'));
          const dataLine = lines.find((line) => line.startsWith('data:'));
          if (!eventLine || !dataLine) continue;

          const eventName = eventLine.slice(6).trim();
          const payload = JSON.parse(dataLine.slice(5).trim());

          if (eventName === 'meta') {
            setLatestState(payload.state ?? null);
            setLatestIntervention(payload.intervention ?? null);
            draftMessages = updateAssistantDraft(draftMessages, assistantId, {
              mode: payload.mode ?? chatMode,
            });
            updateDiaryMessages(draftMessages);
          }

          if (eventName === 'chunk') {
            const currentAssistant = draftMessages.find((item) => item.id === assistantId);
            draftMessages = updateAssistantDraft(draftMessages, assistantId, {
              content: `${toRenderableText(currentAssistant?.content || '')}${toRenderableText(payload.content || '')}`,
            });
            updateDiaryMessages(draftMessages);
          }

          if (eventName === 'done') {
            draftMessages = updateAssistantDraft(draftMessages, assistantId, {
              content: toRenderableText(payload.reply || ''),
              toolTraces: Array.isArray(payload.toolTraces) ? payload.toolTraces : [],
              actionCard: payload.actionCard ?? null,
            });
            updateDiaryMessages(draftMessages);
          }

          if (eventName === 'error') {
            draftMessages = updateAssistantDraft(draftMessages, assistantId, {
              content: toRenderableText(payload.message || '小智有点走神啦，再和我说一遍好不好～'),
            });
            updateDiaryMessages(draftMessages);
          }
        }
      }

    } catch (error) {
      console.error('AI 接口调用异常:', error);
      setLatestState(null);
      setLatestIntervention(null);
      const errorMsg = '小智有点走神啦，再和我说一遍好不好～';
      
      if (typewriterEffectEnabled) {
        await typewriterEffect(errorMsg, updatedMessages);
      } else {
        const aiMessage: Message = {
          id: (Date.now() + 1).toString(),
          content: errorMsg,
          role: 'assistant',
          timestamp: Date.now(),
          type: 'text',
        };
        updateDiaryMessages([...updatedMessages, aiMessage]);
      }
    }
  };

  // 提示词点击处理
  const handlePromptClick = (prompt: string) => {
    setInputValue(prompt);
    sendMessage(prompt);
  };

  const runSafetyFlowDemo = async () => {
    await sendMessage(safetyFlowPrompts[0]);
    setTimeout(() => {
      void sendMessage(safetyFlowPrompts[1]);
    }, typewriterEffectEnabled ? 1800 : 300);
  };

  // 新建日记
  const handleNewDiary = async () => {
    const realWeather = await fetchRealWeather();
    const newDiaryPayload: DiaryEntry = {
      id: Date.now().toString(),
      timestamp: Date.now(),
      weather: realWeather.weather,
      location: realWeather.location,
      messages: []
    };

    try {
      const newDiary = await createDiary(newDiaryPayload)
      const updatedDiaries = [newDiary, ...diaryList]
      setDiaryList(updatedDiaries)
      setActiveDiaryId(newDiary.id)
    } catch (error) {
      console.error('新建日记失败:', error)
    }
  };

  // 未登录处理
  if (status === 'loading' || isLoadingDiaries) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fff9f0] dark:bg-[#1a1a2e]">
        <div className="text-[#9a7b69] dark:text-[#e0e0e0]">加载中...</div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fff9f0] dark:bg-[#1a1a2e]">
        <div className="text-[#9a7b69] dark:text-[#e0e0e0]">请先登录...</div>
      </div>
    );
  }

  // 无日记处理
  if (!activeDiary) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#fff9f0] dark:bg-[#1a1a2e]">
        <div className="text-[#9a7b69] dark:text-[#e0e0e0] mb-4">暂无日记，创建一个新的开始吧～</div>
        <button
          onClick={handleNewDiary}
          className={`px-6 py-3 rounded-lg hover:opacity-90 transition-colors ${
            isDarkMode 
              ? 'bg-[#f9e0c7]/30 text-[#e0e0e0]' 
              : 'bg-[#f9e0c7] text-[#9a7b69]'
          }`}
        >
          新建日记
        </button>
      </div>
    );
  }

  return (
    <div className={`min-h-screen flex flex-col md:flex-row overflow-hidden ${
      isDarkMode ? 'dark bg-[#1a1a2e]' : 'bg-[#fff9f0]'
    }`}>
      {/* 设置面板 */}
      <SettingsPanel 
        isOpen={settingsOpen} 
        onClose={() => setSettingsOpen(false)}
        onToggleDarkMode={toggleDarkMode}
        isDarkMode={isDarkMode}
        notificationsEnabled={notificationsEnabled}
        onToggleNotifications={toggleNotifications}
        autoSaveEnabled={autoSaveEnabled}
        onToggleAutoSave={toggleAutoSave}
        typewriterEffectEnabled={typewriterEffectEnabled}
        onToggleTypewriterEffect={toggleTypewriterEffect}
        morningCheckinEnabled={checkinPreference?.morning_enabled === 1}
        onToggleMorningCheckin={() => { void toggleMorningCheckin() }}
        nightCheckinEnabled={checkinPreference?.night_enabled === 1}
        onToggleNightCheckin={() => { void toggleNightCheckin() }}
        checkinStatusText={checkinStatusText}
        onLogout={handleLogout}
      />

      {/* 侧边栏 */}
      <motion.aside 
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5 }}
        className={`w-full md:w-80 border-r ${
          isDarkMode ? 'border-[#2d2d44] bg-[#16213e]' : 'border-[#e8dfd9] bg-[#fff9f0]'
        } h-screen flex-shrink-0 z-20 flex flex-col`}
      >
        {/* 顶部区域 */}
        <div className="p-4">
          <div className="flex justify-between items-center mb-3">
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-[#9a7b69] dark:text-[#e0e0e0]">智绘心晴</h2>
              <Link
                href="/"
                className={`rounded-full px-3 py-1 text-xs ${
                  isDarkMode ? 'bg-[#2d2d44] text-[#d6e5ff]' : 'bg-white text-[#8b7467]'
                }`}
              >
                返回首页
              </Link>
            </div>
            <div className="flex gap-2">
              <button 
                onClick={toggleDarkMode}
                className={`p-2 rounded-full ${
                  isDarkMode ? 'bg-[#2d2d44]' : 'bg-[#f0e6d6]'
                }`}
              >
                {isDarkMode ? '☀️' : '🌙'}
              </button>
              <button 
                onClick={() => setSettingsOpen(true)} 
                className={`p-2 rounded-full ${
                  isDarkMode ? 'bg-[#2d2d44]' : 'bg-[#f0e6d6]'
                }`}
              >
                ⚙️
              </button>
            </div>
          </div>
          <div className={`mb-3 rounded-2xl p-1 ${isDarkMode ? 'bg-[#223252]' : 'bg-[#f4ebde]'}`}>
            <div className="grid grid-cols-2 gap-1">
              {[
                { id: 'vent' as const, label: '倾诉模式', hint: '偏陪伴' },
                { id: 'support' as const, label: '支持模式', hint: '偏整理' },
              ].map((modeItem) => (
                <button
                  key={modeItem.id}
                  onClick={() => setChatMode(modeItem.id)}
                  className={`rounded-2xl px-3 py-3 text-left transition-colors ${
                    chatMode === modeItem.id
                      ? isDarkMode
                        ? 'bg-[#3a4f7a] text-white'
                        : 'bg-white text-[#7f6758]'
                      : isDarkMode
                        ? 'text-[#c4d1ea]'
                        : 'text-[#9d8372]'
                  }`}
                >
                  <div className="text-sm font-semibold">{modeItem.label}</div>
                  <div className="mt-1 text-xs opacity-80">{modeItem.hint}</div>
                </button>
              ))}
            </div>
          </div>
          {/* 天气组件 - 添加回调 */}
          <WeatherWidget onWeatherChange={handleWeatherChange} />
          <div className={`mt-3 rounded-2xl px-4 py-3 text-xs ${
            isDarkMode ? 'bg-[#223252] text-[#d6e5ff]' : 'bg-[#f4ebde] text-[#8d7465]'
          }`}>
            <div className="flex items-center justify-between gap-3">
              <div className="font-semibold">系统小确幸</div>
              <button
                onClick={() => setShowSmallJoyBox((value) => !value)}
                className={`rounded-full px-3 py-1 ${
                  isDarkMode ? 'bg-[#365181] text-white' : 'bg-white text-[#7d6759]'
                }`}
              >
                {showSmallJoyBox ? '收起' : '主动记录'}
              </button>
            </div>
            <div className="mt-1 leading-5">
              {shouldRecommendSmallJoy
                ? '最近连续两次晚安打分都低于 2，系统建议你记一件今天没有那么糟的小事。'
                : '可以主动记下一件今天的小确幸，帮助自己保留一点轻的东西。'}
            </div>
            {showSmallJoyBox && (
              <div className="mt-3">
                <textarea
                  value={smallJoyDraft}
                  onChange={(e) => setSmallJoyDraft(e.target.value)}
                  placeholder="比如：今天晒到了太阳、喝到一杯热水、有人回了我的消息。"
                  className={`min-h-[88px] w-full rounded-2xl border px-3 py-3 text-sm outline-none ${
                    isDarkMode
                      ? 'border-white/10 bg-[#18253e] text-white placeholder:text-white/45'
                      : 'border-[#e6d8cd] bg-white text-[#6e594d] placeholder:text-[#b39988]'
                  }`}
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={() => { void saveSmallJoy(shouldRecommendSmallJoy ? 'system_recommended' : 'manual') }}
                    disabled={isSavingSmallJoy}
                    className={`rounded-full px-3 py-2 text-sm ${
                      isDarkMode ? 'bg-[#8fb0ff] text-[#152240]' : 'bg-[#9a7b69] text-white'
                    }`}
                  >
                    {isSavingSmallJoy ? '记录中...' : '保存小确幸'}
                  </button>
                  <a
                    href="/"
                    className={`rounded-full border px-3 py-2 text-sm ${
                      isDarkMode ? 'border-white/15 text-white/85' : 'border-[#ddccc0] text-[#856d60]'
                    }`}
                  >
                    去首页看全部
                  </a>
                </div>
              </div>
            )}
          </div>

        </div>
        
        {/* 新建日记按钮 */}
        <div className="px-2 pb-2">
          <button 
            onClick={handleNewDiary} 
            className={`w-full py-3 px-4 rounded-lg hover:opacity-90 transition-colors ${
              isDarkMode 
                ? 'bg-[#f9e0c7]/30 text-[#e0e0e0]' 
                : 'bg-[#f9e0c7] text-[#9a7b69]'
            }`}
          >
            新建日记
          </button>
        </div>
        
        {/* 日记列表 */}
        <div className="flex-1 overflow-y-auto">
          <DiarySidebar
            diaryList={diaryList}
            activeDiaryId={activeDiaryId}
            onSelectDiary={(id) => setActiveDiaryId(id)}
            onDeleteDiary={async (id) => {
              try {
                await deleteDiaryById(id)
                const updatedDiaries = diaryList.filter(d => d.id !== id);
                setDiaryList(updatedDiaries);
                setActiveDiaryId(updatedDiaries[0]?.id || null);
              } catch (error) {
                console.error(`删除日记 ${id} 失败:`, error)
              }
            }}
          />
        </div>
      </motion.aside>

      {/* 主聊天区域 */}
      <main className={`flex-1 h-screen flex flex-col ${
        isDarkMode ? 'bg-[#1a1a2e]' : 'bg-[#fff9f0]'
      } z-20`}>
        {/* 消息列表 */}
        <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4">
          {activeCheckin && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className={`mb-4 rounded-3xl border px-5 py-5 ${
                isDarkMode
                  ? 'border-[#5d6d96] bg-[#223252] text-[#e6eefc]'
                  : 'border-[#d9c8bb] bg-white text-[#6a5448]'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold">
                    {activeCheckin.kind === 'morning' ? '早安推送' : '晚安打分'}
                  </div>
                  <p className="mt-1 text-sm leading-6">
                    {activeCheckin.kind === 'morning'
                      ? '记录一下今天早晨的精神状态，1 分最低，5 分最好。'
                      : '给今天整体情绪打个分，再选一个最关键的事件类型。'}
                  </p>
                </div>
                <div className="text-xs opacity-70">
                  {activeCheckin.kind === 'morning' ? '每日 08:00' : '每日 22:00'}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5].map((score) => (
                  <button
                    key={score}
                    onClick={() => setCheckinScore(score)}
                    className={`h-10 w-10 rounded-full border text-sm font-semibold transition-colors ${
                      checkinScore === score
                        ? isDarkMode
                          ? 'border-[#a7c0ff] bg-[#365181] text-white'
                          : 'border-[#9a7b69] bg-[#9a7b69] text-white'
                        : isDarkMode
                          ? 'border-white/15 bg-white/5 text-white/90'
                          : 'border-[#dccabd] bg-[#faf4ee] text-[#7e6657]'
                    }`}
                  >
                    {score}
                  </button>
                ))}
              </div>

              {activeCheckin.kind === 'night' && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {nightEventOptions.map((option) => (
                    <button
                      key={option.id}
                      onClick={() => setCheckinEventType(option.id)}
                      className={`rounded-full border px-3 py-2 text-xs transition-colors ${
                        checkinEventType === option.id
                          ? isDarkMode
                            ? 'border-[#a7c0ff] bg-[#365181] text-white'
                            : 'border-[#9a7b69] bg-[#f0e1d5] text-[#7b6254]'
                          : isDarkMode
                            ? 'border-white/15 bg-white/5 text-white/90'
                            : 'border-[#dccabd] bg-white text-[#8c7365]'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}

              <textarea
                value={checkinNote}
                onChange={(e) => setCheckinNote(e.target.value)}
                placeholder={activeCheckin.kind === 'morning' ? '可选：一句话描述现在的状态' : '可选：补充今天最关键的事情'}
                className={`mt-4 min-h-[88px] w-full rounded-2xl border px-4 py-3 text-sm outline-none ${
                  isDarkMode
                    ? 'border-white/10 bg-[#18253e] text-white placeholder:text-white/45'
                    : 'border-[#e6d8cd] bg-[#fffaf5] text-[#6e594d] placeholder:text-[#b39988]'
                }`}
              />

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  onClick={() => { void submitCheckin() }}
                  disabled={isSubmittingCheckin}
                  className={`rounded-full px-4 py-2 text-sm font-medium ${
                    isDarkMode ? 'bg-[#8fb0ff] text-[#152240]' : 'bg-[#9a7b69] text-white'
                  }`}
                >
                  {isSubmittingCheckin ? '提交中...' : '提交打卡'}
                </button>
                <button
                  onClick={() => { void declineCheckin() }}
                  disabled={isSubmittingCheckin}
                  className={`rounded-full border px-4 py-2 text-sm ${
                    isDarkMode ? 'border-white/15 text-white/85' : 'border-[#ddccc0] text-[#856d60]'
                  }`}
                >
                  明确拒绝并停止此类提醒
                </button>
              </div>
            </motion.div>
          )}

          {interventionCardVisible && latestIntervention && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className={`mb-4 rounded-2xl border px-4 py-4 ${
                latestIntervention.type === 'safety_check'
                  ? isDarkMode
                    ? 'border-[#7f4452] bg-[#3b2430] text-[#f7d6dc]'
                    : 'border-[#f1b6c3] bg-[#fff0f4] text-[#8a4457]'
                  : isDarkMode
                    ? 'border-[#4b556f] bg-[#1f2a44] text-[#d6e5ff]'
                    : 'border-[#bfd7ff] bg-[#eef5ff] text-[#4c628a]'
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold">
                    {interventionTitleMap[latestIntervention.type]}
                  </div>
                  <p className="mt-1 text-sm leading-6">{interventionDescription}</p>
                </div>

              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                {latestState?.stressors?.map((item) => (
                  <span
                    key={item}
                    className={`rounded-full px-2 py-1 ${
                      isDarkMode ? 'bg-white/10 text-white/90' : 'bg-white text-[#6d5a4f]'
                    }`}
                  >
                    {item}
                  </span>
                ))}
              </div>
              {latestIntervention.type === 'breathing_guide' && (
                <div className={`mt-4 rounded-2xl border px-4 py-4 text-sm ${
                  isDarkMode ? 'border-white/10 bg-white/5 text-white/90' : 'border-[#d7e2f1] bg-white/80 text-[#5b6f92]'
                }`}>
                  <div className="font-semibold">先做 3 轮呼吸</div>
                  <div className="mt-2 grid gap-2 md:grid-cols-3">
                    <div className={`rounded-xl px-3 py-3 ${isDarkMode ? 'bg-[#31415d]' : 'bg-[#f3f8ff]'}`}>
                      <div className="text-xs opacity-70">1</div>
                      <div className="mt-1 font-medium">吸气 4 秒</div>
                    </div>
                    <div className={`rounded-xl px-3 py-3 ${isDarkMode ? 'bg-[#31415d]' : 'bg-[#f3f8ff]'}`}>
                      <div className="text-xs opacity-70">2</div>
                      <div className="mt-1 font-medium">停 2 秒</div>
                    </div>
                    <div className={`rounded-xl px-3 py-3 ${isDarkMode ? 'bg-[#31415d]' : 'bg-[#f3f8ff]'}`}>
                      <div className="text-xs opacity-70">3</div>
                      <div className="mt-1 font-medium">呼气 6 秒</div>
                    </div>
                  </div>
                  <p className="mt-3 text-xs opacity-80">不用追求做对，只要把呼气放慢一点就够了。</p>
                </div>
              )}
            </motion.div>
          )}
          {activeDiary.messages.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="flex flex-col items-center justify-center space-y-6 h-full"
            >
              <p className={`text-lg mb-6 text-center ${
                isDarkMode ? 'text-[#e0e0e0]' : 'text-[#9a7b69]'
              }`}>
                {chatMode === 'support' ? '选择下方提示词开始整理，或在输入框描述你现在卡住的地方～' : '选择下方提示词开始倾诉，或在输入框自定义内容～'}
              </p>
              {starterPrompts.map((prompt, index) => (
                <motion.button
                  key={index}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.3, delay: index * 0.1 }}
                  onClick={() => handlePromptClick(prompt)}
                  className={`px-8 py-3 rounded-lg hover:opacity-90 transition-colors w-full max-w-md text-left ${
                    isDarkMode 
                      ? 'bg-[#2d2d44] text-[#e0e0e0] border border-[#3d3d5c]' 
                      : 'bg-white border border-[#f0e6d6] text-[#9a7b69] hover:bg-[#f9e0c7]'
                  }`}
                >
                  {prompt}
                </motion.button>
              ))}
            </motion.div>
          ) : (
            <div className="space-y-6">
              {activeDiary.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div 
                    className={`max-w-[80%] p-3 rounded-2xl ${
                      msg.role === 'user'
                        ? isDarkMode ? 'bg-[#2d2d44]' : 'bg-[#f0e6d6]'
                        : isDarkMode ? 'bg-[#3d3d5c]' : 'bg-[#f5f5f5]'
                    }`}
                  >
                    {msg.type === 'text' && (
                      msg.role === 'assistant' && msg.mode === 'support'
                        ? <MarkdownBubble content={toRenderableText(msg.content)} />
                        : <p className="whitespace-pre-wrap">{toRenderableText(msg.content)}</p>
                    )}
                    {msg.type === 'image' && (
                      <div>
                        <img 
                          src={msg.content} 
                          alt="图片" 
                          className="max-h-60 rounded-lg object-contain"
                        />
                        {msg.fileName && (
                          <p className="text-xs mt-1 opacity-80">{msg.fileName}</p>
                        )}
                      </div>
                    )}
                    {msg.type === 'file' && (
                      <a 
                        href={msg.content} 
                        download={msg.fileName}
                        className="flex items-center gap-2 p-2 bg-opacity-20 bg-white rounded-md"
                      >
                        <span>📎</span>
                        <div>
                          <p className="truncate">{msg.fileName}</p>
                          <p className="text-xs">{formatFileSize(msg.fileSize || 0)}</p>
                        </div>
                      </a>
                    )}
                    {msg.role === 'assistant' && Array.isArray(msg.toolTraces) && msg.toolTraces.length > 0 && (
                      <div className={`mt-3 rounded-xl border p-3 text-xs ${
                        isDarkMode ? 'border-white/10 bg-white/5' : 'border-[#d7e2f1] bg-[#f7fbff]'
                      }`}>
                        <div className="font-semibold">本轮调用工具</div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {msg.toolTraces.map((trace, index) => (
                            <div
                              key={`${trace.name}-${index}`}
                              className={`rounded-full px-2 py-1 ${
                                isDarkMode ? 'bg-[#31415d] text-[#dce7ff]' : 'bg-white text-[#58729a]'
                              }`}
                            >
                              {trace.name}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {msg.role === 'assistant' && msg.actionCard && (
                      <div className={`mt-3 rounded-2xl border p-4 ${
                        isDarkMode ? 'border-[#4d5f87] bg-[#25314d]' : 'border-[#cfe0ff] bg-[#f5f9ff]'
                      }`}>
                        <div className="text-sm font-semibold">{msg.actionCard.title}</div>
                        <p className="mt-2 text-sm leading-6">{msg.actionCard.summary}</p>
                        <ol className="mt-3 space-y-2 text-sm">
                          {msg.actionCard.steps.map((step, index) => (
                            <li key={`${msg.actionCard?.id}-${index}`} className="flex gap-2">
                              <span className="font-semibold">{index + 1}.</span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                    <p className="text-xs mt-1 opacity-70 text-right">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 输入框 */}
        <div className={`p-4 border-t ${isDarkMode ? 'border-[#2d2d44]' : 'border-[#e8dfd9]'}`}>
          {selectedFile && (
            <div className={`mb-3 p-3 rounded-lg ${isDarkMode ? 'bg-gray-800' : 'bg-gray-100'} flex items-center gap-3`}>
              {imagePreviewUrl && (
                <img src={imagePreviewUrl} alt="预览" className="w-16 h-16 object-cover rounded-md" />
              )}
              {!imagePreviewUrl && (
                <div className={`w-16 h-16 rounded-md flex items-center justify-center ${isDarkMode ? 'bg-gray-700' : 'bg-gray-200'}`}>
                  📄
                </div>
              )}
              <div className="flex-1">
                <p className="font-medium truncate">{selectedFile.name}</p>
                <p className="text-xs opacity-80">{formatFileSize(selectedFile.size)}</p>
              </div>
              <button 
                onClick={cancelFileSelection}
                className={`p-2 rounded-full ${isDarkMode ? 'bg-gray-700' : 'bg-gray-200'}`}
              >
                ✕
              </button>
            </div>
          )}

          <div className="flex gap-2 items-end">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
            >
              📎
            </button>
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileChange}
              className="hidden"
              accept="image/*,.txt,.pdf,.doc,.docx,.xls,.xlsx"
            />

            <textarea
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="输入你想倾诉的内容.."
              className="flex-1 bg-transparent border-none outline-none resize-none min-h-[44px] max-h-[200px] text-[#33302E] dark:text-[#e0e0e0]"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
            />
            
            <button
              onClick={() => sendMessage()}
              disabled={!inputValue.trim() && !selectedFile}
              className={`px-6 py-2 rounded-lg transition-colors ${
                (inputValue.trim() || selectedFile)
                  ? 'bg-[#4285f4] text-white hover:bg-blue-600'
                  : 'bg-gray-200 dark:bg-gray-700 text-gray-400 cursor-not-allowed'
              }`}
            >
              {selectedFile ? '发送文件' : '发送'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
