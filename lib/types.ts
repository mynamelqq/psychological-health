// lib/types.ts
// 消息类型
export interface Message {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  timestamp: number;
  type?: 'text' | 'image' | 'file';
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
}

// 日记条目类型
export interface DiaryEntry {
  id: string;
  timestamp: number;
  weather: string;
  location: string;
  messages: Message[];
}

// 登录注册表单类型
export interface AuthFormData {
  email: string;
  password: string;
  name?: string;
}

// 天气位置返回类型
export interface WeatherLocation {
  weather: string;
  location: string;
  date: string;
  temperature?: string;
  wind?: string;
  humidity?: string;
}
