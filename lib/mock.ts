import { WeatherLocation } from './types'
import { format } from 'date-fns'

// 随机天气/位置池
const WEATHER_LIST = ['晴', '阴', '小雨', '多云', '晴转多云', '阴转小雨']
const LOCATION_LIST = ['北京', '上海', '广州', '深圳', '杭州', '成都', '重庆', '武汉']

// 获取Mock天气和地理位置
export const getMockWeatherLocation = async (): Promise<WeatherLocation> => {
  // 模拟API请求延迟
  await new Promise(resolve => setTimeout(resolve, 500))
  const randomWeather = WEATHER_LIST[Math.floor(Math.random() * WEATHER_LIST.length)]
  const randomLocation = LOCATION_LIST[Math.floor(Math.random() * LOCATION_LIST.length)]
  return {
    weather: randomWeather,
    location: randomLocation,
    date: format(new Date(), 'yyyy年MM月dd日')
  }
}