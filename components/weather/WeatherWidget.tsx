// components/weather/WeatherWidget.tsx
'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface WeatherData {
  weather: string;
  location: string;
  date: string;
  temperature?: string;
}

interface WeatherWidgetProps {
  onWeatherChange?: (weather: string, location: string) => void;  // 修改：传递天气和位置
}

const commonCities = [
  '北京', '上海', '广州', '深圳', '杭州', 
  '成都', '重庆', '武汉', '南京', '苏州'
];

const weatherIconMap: Record<string, string> = {
  '晴': '☀️',
  '多云': '⛅',
  '阴': '☁️',
  '小雨': '🌧️',
  '中雨': '🌧️',
  '大雨': '🌧️',
  '暴雨': '⛈️',
  '阵雨': '🌦️',
  '雷阵雨': '⛈️',
  '雪': '❄️',
  '小雪': '❄️',
  '雾': '🌫️',
  '霾': '🌫️',
};

export default function WeatherWidget({ onWeatherChange }: WeatherWidgetProps) {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCitySelector, setShowCitySelector] = useState(false);
  const [searchCity, setSearchCity] = useState('');
  const [searchResults, setSearchResults] = useState<string[]>([]);

  const fetchWeather = async (city?: string) => {
    setLoading(true);
    try {
      const url = city ? `/api/weather?city=${encodeURIComponent(city)}` : '/api/weather';
      const res = await fetch(url);
      const data = await res.json();
      
      setWeather(data);
      if (data.location && data.location !== 'undefined') {
        localStorage.setItem('userCity', data.location);
      }
      
      // 天气变化时通知父组件
      if (onWeatherChange && data.weather && data.location) {
        onWeatherChange(data.weather, data.location);
      }
    } catch (error) {
      console.error('获取天气失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const getCurrentLocation = () => {
    setShowCitySelector(false);
    setLoading(true);
    
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${position.coords.latitude}&lon=${position.coords.longitude}`
            );
            const data = await res.json();
            const city = data.address?.city || data.address?.town || data.address?.state || '北京';
            await fetchWeather(city);
          } catch (error) {
            console.error('获取位置失败:', error);
            fetchWeather();
          }
        },
        (error) => {
          console.error('定位失败:', error);
          fetchWeather();
        }
      );
    } else {
      fetchWeather();
    }
  };

  useEffect(() => {
    const savedCity = localStorage.getItem('userCity');
    if (savedCity && savedCity !== 'undefined') {
      fetchWeather(savedCity);
    } else {
      getCurrentLocation();
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchCity.trim()) {
        const filtered = commonCities.filter(city => city.includes(searchCity));
        setSearchResults(filtered);
      } else {
        setSearchResults([]);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchCity]);

  const handleCitySelect = (city: string) => {
    fetchWeather(city);
    setShowCitySelector(false);
    setSearchCity('');
    setSearchResults([]);
  };

  const getWeatherIcon = (weatherText: string) => {
    for (const [key, icon] of Object.entries(weatherIconMap)) {
      if (weatherText.includes(key)) {
        return icon;
      }
    }
    return '🌤️';
  };

  if (loading && !weather) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-white/50 rounded-full">
        <div className="w-5 h-5 border-2 border-[#9a7b69] border-t-transparent rounded-full animate-spin"></div>
        <span className="text-sm text-gray-500">加载天气...</span>
      </div>
    );
  }

  return (
    <div className="relative">
      <motion.div
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={() => setShowCitySelector(!showCitySelector)}
        className="flex items-center gap-2 px-3 py-2 bg-white/80 backdrop-blur-sm rounded-full shadow-sm cursor-pointer hover:bg-white transition-all"
      >
        <span className="text-2xl">{weather ? getWeatherIcon(weather.weather) : '🌤️'}</span>
        <div>
          <div className="text-sm font-medium text-gray-700">{weather?.location || '加载中...'}</div>
          <div className="text-xs text-gray-500">
            {weather?.weather} {weather?.temperature}
          </div>
        </div>
        <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </motion.div>

      <AnimatePresence>
        {showCitySelector && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="absolute top-full left-0 mt-2 bg-white rounded-2xl shadow-xl border p-4 z-50 w-64"
          >
            <button
              onClick={getCurrentLocation}
              className="w-full mb-3 px-4 py-2 bg-[#9a7b69] text-white rounded-xl text-sm"
            >
              📍 使用当前位置
            </button>
            
            <input
              type="text"
              placeholder="搜索城市..."
              value={searchCity}
              onChange={(e) => setSearchCity(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50 rounded-lg border text-sm mb-2"
            />
            
            {searchResults.length > 0 && (
              <div className="max-h-40 overflow-y-auto mb-2">
                {searchResults.map(city => (
                  <button
                    key={city}
                    onClick={() => handleCitySelect(city)}
                    className="w-full px-3 py-2 text-left hover:bg-gray-50 rounded-lg text-sm"
                  >
                    {city}
                  </button>
                ))}
              </div>
            )}
            
            <div className="text-xs text-gray-400 mb-1">常用城市</div>
            <div className="grid grid-cols-3 gap-1">
              {commonCities.slice(0, 9).map(city => (
                <button
                  key={city}
                  onClick={() => handleCitySelect(city)}
                  className="px-2 py-1 text-sm bg-gray-50 rounded-lg"
                >
                  {city}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}