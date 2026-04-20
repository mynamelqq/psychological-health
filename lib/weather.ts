// lib/weather.ts
import { WeatherLocation } from './types';

// 使用免费的 wttr.in 天气服务（无需 API Key）
export async function getRealTimeWeather(city?: string): Promise<WeatherLocation> {
  try {
    let location = city || await getUserLocation();
    
    // 使用 wttr.in 获取天气
    const url = `https://wttr.in/${encodeURIComponent(location)}?format=%C|%t|%l&lang=zh`;
    const response = await fetch(url);
    const data = await response.text();
    
    if (data && !data.includes('Unknown')) {
      const parts = data.split('|');
      let weatherText = parts[0] || '晴';
      const temperature = parts[1] || '未知';
      const cityName = parts[2] || location;
      
      // 简化天气描述
      weatherText = simplifyWeather(weatherText);
      
      return {
        weather: weatherText,
        location: cityName.replace('市', ''),
        date: formatDate(new Date()),
        temperature: temperature,
      };
    } else {
      return getDefaultWeather(location);
    }
  } catch (error) {
    console.error('获取天气失败:', error);
    return getDefaultWeather(city || '北京');
  }
}

// 获取用户地理位置（通过 IP）
async function getUserLocation(): Promise<string> {
  try {
    // 使用 ipapi.co 获取位置
    const res = await fetch('https://ipapi.co/json/');
    const data = await res.json();
    return data.city || '南京';
  } catch (error) {
    console.error('获取用户位置失败:', error);
    return '南京';
  }
}

// 简化天气描述
function simplifyWeather(weather: string): string {
  const weatherMap: Record<string, string> = {
    'Sunny': '晴',
    'Clear': '晴',
    'Partly cloudy': '多云',
    'Cloudy': '多云',
    'Overcast': '阴',
    'Light rain': '小雨',
    'Moderate rain': '中雨',
    'Heavy rain': '大雨',
    'Rain': '雨',
    'Thunderstorm': '雷阵雨',
    'Snow': '雪',
    'Light snow': '小雪',
    'Heavy snow': '大雪',
    'Fog': '雾',
    'Mist': '雾',
    'Haze': '霾',
  };
  
  for (const [key, value] of Object.entries(weatherMap)) {
    if (weather.toLowerCase().includes(key.toLowerCase())) {
      return value;
    }
  }
  return weather;
}

// 格式化日期
function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const weekday = weekdays[date.getDay()];
  return `${year}年${month}月${day}日 ${weekday}`;
}

// 默认天气
// lib/weather.ts - 修改最后部分
function getDefaultWeather(city: string = '北京'): WeatherLocation {
  return {
    weather: '晴',
    location: '南京',  // 改成南京
    date: formatDate(new Date()),
    temperature: '未知',
  };
}