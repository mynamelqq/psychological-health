import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import {
  chatTurnOperations,
  diaryOperations,
  interventionLogOperations,
  senseLogOperations,
  type DiaryMessage,
  userStateOperations,
} from '@/lib/db';
import {
  aggregateUserState,
  applySafetyConfirmationOverride,
  buildHomeCards,
  decideIntervention,
  formatMessages,
  senseUserState,
  shouldTriggerImmediateSafetyFallback,
  shouldUseStrongIntervention,
} from '@/lib/mental-support';
import {
  analyzeMentalStateWithStrongModel,
  planInterventionWithStrongModel,
} from '@/lib/strong-model';
import { generateAgentReplyStream, isDashScopeConfigured, type ChatMode } from '@/lib/langchain-agent';

const SHORT_TERM_MEMORY_LIMIT = 4;
const SUMMARY_TRIGGER_COUNT = 8;
const SUMMARY_MAX_CHARS = 220;
const encoder = new TextEncoder();

const getUserIdFromRequest = async (request: NextRequest): Promise<number | null> => {
  const token = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });

  const userId = Number(token?.id);
  return Number.isInteger(userId) && userId > 0 ? userId : null;
};

const callLocalModel = async (prompt: string): Promise<string> => {
  const response = await fetch('http://localhost:8080/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'default',
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
      stream: false,
      temperature: 0.7,
      stop: ['<|im_end|>'],
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(`模型服务调用失败: ${response.status} ${JSON.stringify(data)}`);
  }

  const content = data?.choices?.[0]?.message?.content ?? data?.response ?? '';
  return String(content).trim();
};

const toSseEvent = (event: string, data: unknown) =>
  encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

const streamFixedText = async function* (text: string): AsyncGenerator<string, void, unknown> {
  const parts = text.match(/.{1,14}/g) ?? [text];
  for (const part of parts) {
    yield part;
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
};

const streamLocalModel = async function* (prompt: string): AsyncGenerator<string, void, unknown> {
  const response = await fetch('http://localhost:8080/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'default',
      messages: [{ role: 'user', content: prompt }],
      stream: true,
      temperature: 0.7,
      stop: ['<|im_end|>'],
    }),
  });

  if (!response.ok || !response.body) {
    const fallback = await callLocalModel(prompt);
    yield* streamFixedText(fallback);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) {
        continue;
      }

      const payload = trimmed.slice(5).trim();
      if (!payload || payload === '[DONE]') {
        continue;
      }

      try {
        const json = JSON.parse(payload);
        const chunk = json?.choices?.[0]?.delta?.content ?? json?.choices?.[0]?.message?.content ?? '';
        if (chunk) {
          yield String(chunk);
        }
      } catch {
        // ignore invalid partial frames
      }
    }
  }
};

const buildSummaryPrompt = (summary: string | null | undefined, messagesToSummarize: DiaryMessage[]) => `
你是一个对话记忆整理助手。请把下面对话整理成供心理陪伴助手使用的长期记忆摘要。
要求：
1. 只保留稳定、有持续价值的信息，例如长期情绪模式、压力来源、重要人物关系、偏好、反复提及的困扰。
2. 不要照抄原文，不要编造，不要输出分析过程。
3. 用中文，控制在 ${SUMMARY_MAX_CHARS} 字以内。
4. 如果已有摘要，请在其基础上合并更新。

已有摘要：
${summary || '无'}

新增对话：
${formatMessages(messagesToSummarize)}
`.trim();

const buildChatPrompt = (params: {
  summary: string | null | undefined;
  recentMessages: DiaryMessage[];
  content: string;
  isFile: boolean;
  fileName: string;
  sensedState: ReturnType<typeof senseUserState>;
  intervention: ReturnType<typeof decideIntervention>;
}): string => {
  const currentInput = params.isFile
    ? `用户上传了${params.fileName ? `文件「${params.fileName}」` : '一个文件'}，请结合上下文用温暖、共情的语气回复，引导用户交流，控制在 50 字以内。`
    : `用户当前说：${params.content}`;

  return `
你是温暖的心灵陪伴助手「小智」。
要求：
1. 回复自然、温柔、共情，不要太官方。
2. 优先围绕用户当下情绪回应。
3. 如果有调节建议，只给非常轻的一步，不要一次给很多。
4. 如果存在高风险信号，优先确认安全并鼓励联系现实支持，不要假装能替代专业帮助。
【长期记忆摘要】
${params.summary || '暂无'}
【结束】
【当前状态判断】
情绪: ${params.sensedState.mood}
风险等级: ${params.sensedState.riskLevel}
趋势: ${params.sensedState.trend}
压力源: ${params.sensedState.stressors.length > 0 ? params.sensedState.stressors.join('、') : '未识别'}
判断原因: ${params.sensedState.reason}
【结束】
【干预策略】
类型: ${params.intervention.type}
说明: ${params.intervention.prompt}
触发原因: ${params.intervention.reason}
【结束】
【短期上下文】
${params.recentMessages.length > 0 ? formatMessages(params.recentMessages) : '暂无'}
【结束】
【当前输入】
${currentInput}
【结束】
`.trim();
};

export async function POST(request: NextRequest) {
  try {
    const userId = await getUserIdFromRequest(request);

    if (!userId) {
      return NextResponse.json(
        { success: false, reply: '请先登录后再继续对话。' },
        { status: 401 }
      );
    }

    const { diaryId, content, isFile = false, fileName = '', messages = [], mode = 'vent' } = await request.json();

    if (!diaryId || typeof diaryId !== 'string') {
      return NextResponse.json(
        { success: false, reply: '缺少会话 ID。' },
        { status: 400 }
      );
    }

    const diary = diaryOperations.findById(diaryId, userId);

    if (!diary) {
      return NextResponse.json(
        { success: false, reply: '当前日记不存在。' },
        { status: 404 }
      );
    }

    const conversationMessages: DiaryMessage[] = Array.isArray(messages) && messages.length > 0
      ? messages
      : diary.messages;
    const previousState = userStateOperations.findByUserId(userId);

    const messagesWithoutLatest = conversationMessages.slice(0, -1);
    const recentMessages = messagesWithoutLatest.slice(-SHORT_TERM_MEMORY_LIMIT);
    const summarySourceMessages = messagesWithoutLatest.slice(0, Math.max(0, messagesWithoutLatest.length - SHORT_TERM_MEMORY_LIMIT));
    const ruleBasedState = senseUserState(conversationMessages, previousState);

    const sensedState = applySafetyConfirmationOverride(
      conversationMessages,
      await analyzeMentalStateWithStrongModel(conversationMessages, ruleBasedState, previousState).catch((error) => {
        console.error('强模型状态识别失败，回退规则感知:', error);
        return ruleBasedState;
      }),
      previousState
    );
    let summary = diary.summary;

    if (summarySourceMessages.length >= SUMMARY_TRIGGER_COUNT) {
      const summaryPrompt = buildSummaryPrompt(summary, summarySourceMessages);
      const nextSummary = await callLocalModel(summaryPrompt);

      if (nextSummary) {
        summary = nextSummary;
        diaryOperations.update(diary.id, userId, {
          summary,
          messages: conversationMessages,
        });
      }
    }

    const ruleBasedIntervention = decideIntervention(sensedState);
    const intervention = shouldUseStrongIntervention(sensedState)
      ? await planInterventionWithStrongModel(sensedState, ruleBasedIntervention, summary).catch((error) => {
          console.error('强模型干预决策失败，回退规则决策:', error);
          return ruleBasedIntervention;
        })
      : ruleBasedIntervention;

    senseLogOperations.create({
      user_id: userId,
      diary_id: diary.id,
      mood: sensedState.mood,
      risk_level: sensedState.riskLevel,
      stressors: sensedState.stressors,
      trend: sensedState.trend,
      reason: sensedState.reason,
    });

    const aggregateState = aggregateUserState(previousState, sensedState, intervention);
    const currentUserState = userStateOperations.upsert(userId, {
      current_mood: aggregateState.current_mood,
      risk_level: aggregateState.risk_level,
      stressors: aggregateState.stressors,
      trend: aggregateState.trend,
      last_intervention: aggregateState.last_intervention,
    });

    if (intervention.shouldInject) {
      interventionLogOperations.create({
        user_id: userId,
        diary_id: diary.id,
        trigger_source: 'chat_message',
        intervention_type: intervention.type,
        reason: intervention.reason,
      });
    }

    const chatPrompt = buildChatPrompt({
      summary,
      recentMessages,
      content: typeof content === 'string' ? content : '',
      isFile: Boolean(isFile),
      fileName: typeof fileName === 'string' ? fileName : '',
      sensedState,
      intervention,
    });

    const highRiskFallback = '你现在的状态看起来很危险。请先不要一个人扛着，立刻联系你信任的人，或尽快联系当地心理危机干预/急救热线。如果你愿意，也可以先回复我“我现在是安全的”。';
    const responseMode = (mode === 'support' ? 'support' : 'vent') as ChatMode;
    const homeCards = buildHomeCards(currentUserState, senseLogOperations.findLatestByUserId(userId, 3));
    const useImmediateSafetyFallback = shouldTriggerImmediateSafetyFallback(conversationMessages);

    let streamSource: AsyncGenerator<string, void, unknown>;
    let finalMetaPromise: Promise<{ toolTraces: any[]; actionCard: any | null }>;

    if (useImmediateSafetyFallback) {
      streamSource = streamFixedText(highRiskFallback);
      finalMetaPromise = Promise.resolve({ toolTraces: [], actionCard: null });
    } else if (isDashScopeConfigured()) {
      const streamed = await generateAgentReplyStream({
        mode: responseMode,
        userId,
        diary,
        content: typeof content === 'string' && content.trim() ? content : chatPrompt,
      }).catch((error) => {
        console.error('LangChain 流式模式失败，回退本地模型:', error);
        return null;
      });

      if (streamed) {
        streamSource = streamed.stream;
        finalMetaPromise = streamed.final.then((result) => ({
          toolTraces: result.toolTraces,
          actionCard: result.actionCard,
        }));
      } else {
        streamSource = streamLocalModel(chatPrompt);
        finalMetaPromise = Promise.resolve({ toolTraces: [], actionCard: null });
      }
    } else {
      streamSource = streamLocalModel(chatPrompt);
      finalMetaPromise = Promise.resolve({ toolTraces: [], actionCard: null });
    }

    const stream = new ReadableStream({
      start: async (controller) => {
        controller.enqueue(toSseEvent('meta', {
          state: sensedState,
          userState: currentUserState,
          intervention,
          homeCards,
          mode: responseMode,
        }));

        let reply = '';
        try {
          for await (const chunk of streamSource) {
            reply += chunk;
            controller.enqueue(toSseEvent('chunk', { content: chunk }));
          }

          const finalMeta = await finalMetaPromise;
          const savedTurn = chatTurnOperations.create({
            user_id: userId,
            diary_id: diary.id,
            mode: responseMode,
            user_message: typeof content === 'string' ? content : '',
            assistant_message: reply || '',
            tool_traces: finalMeta.toolTraces ?? [],
            support_action_card_id: finalMeta.actionCard?.id ?? null,
          });

          controller.enqueue(toSseEvent('done', {
            reply: reply || '小智有点累了，再和我说说话吧～',
            toolTraces: finalMeta.toolTraces ?? [],
            actionCard: finalMeta.actionCard ?? null,
            turnId: savedTurn?.id ?? null,
          }));
          controller.close();
        } catch (error) {
          console.error('流式响应失败:', error);
          controller.enqueue(toSseEvent('error', {
            message: '抱歉，小智暂时没回应，再和我说说话吧～',
          }));
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (error) {

    console.error('模型调用失败:', error);
    return NextResponse.json(
      {
        success: false,
        reply: '抱歉，小智暂时没回应，再和我说说话吧～',
      },
      { status: 500 }
    );
  }
}
