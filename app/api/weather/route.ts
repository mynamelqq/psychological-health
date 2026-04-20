// app/api/weather/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getRealTimeWeather } from '@/lib/weather';

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const city = searchParams.get('city');
    
    const data = await getRealTimeWeather(city || undefined);
    
    return NextResponse.json(data);
  } catch (error) {
    console.error('获取天气失败:', error);
    return NextResponse.json({
      weather: '晴',
      location: '北京',
      date: new Date().toLocaleDateString('zh-CN'),
      temperature: '--',
    });
  }
}