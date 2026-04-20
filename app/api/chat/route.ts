import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const { content } = await req.json();
    
    // 模拟AI回复（生产环境替换为真实API调用）
    const reply = {
      id: Math.random().toString(36).slice(2, 10),
      content: `我感受到了你此刻的心情，关于「${content}」，我想对你说：你的感受非常真实且珍贵，不要压抑自己的情绪，学会和自己的感受和平相处是很重要的一步。`,
      role: 'assistant' as const,
      timestamp: Date.now()
    };

    return NextResponse.json(reply);
  } catch (error) {
    return NextResponse.json(
      { error: "发送消息失败" },
      { status: 500 }
    );
  }
}