import type { DiaryMessage, UserState } from '@/lib/db';
import {
  formatMessages,
  normalizeInterventionDecision,
  normalizeSensedState,
  type SensedState,
  type InterventionDecision,
} from '@/lib/mental-support';

const STRONG_MODEL_BASE_URL = process.env.STRONG_MODEL_BASE_URL || 'https://api-inference.modelscope.cn/v1';
const STRONG_MODEL_API_KEY = process.env.STRONG_MODEL_API_KEY;
const STRONG_MODEL_NAME = process.env.STRONG_MODEL_NAME || 'moonshotai/Kimi-K2.5';

const buildSensePrompt = (messages: DiaryMessage[], previousState?: UserState) => {
  const latestUserMessage = messages.filter((message) => message.role === 'user').slice(-1)[0];

  return `
你是心理支持系统的状态识别模块，不直接安慰用户，只负责输出结构化判断。

请根据下面的聊天上下文，输出一个 JSON 对象，不要输出 Markdown，不要输出解释文字。

字段要求：
- mood: 字符串，表示当前主情绪，例如 anxious / sad / exhausted / positive / stable
- riskLevel: 只能是 low / medium / high
- stressors: 字符串数组，只保留明确出现或高置信度推断的压力源
- trend: 字符串，建议为 steady / fragile / escalating
- reason: 一句简短中文，说明判断依据

判断原则：
1. 仅根据提供内容判断，不要编造病理结论。
2. riskLevel 必须以“最新一条用户消息”为准，不能被更早的历史消息直接决定。
3. 只有最新一条用户消息出现明确自伤、自杀、轻生、结束生命等表达时，riskLevel 才能为 high。
4. 如果最新一条只是一般焦虑、失眠、压力大，可判断为 medium 或 low，但要保守。
5. 历史消息只能用于辅助判断 mood、stressors、trend，不得覆盖最新一条的风险结论。
6. stressors 只保留 0 到 3 个最重要项。

历史状态：
${previousState ? JSON.stringify(previousState, null, 2) : '无'}

最新一条用户消息：
${latestUserMessage ? describeSingleMessage(latestUserMessage) : '无'}

聊天记录：
${formatMessages(messages)}
`.trim();
};

const describeSingleMessage = (message: DiaryMessage): string =>
  message.type === 'text' ? message.content : formatMessages([message]);

const buildInterventionPrompt = (state: SensedState, summary?: string | null) => `
你是心理支持系统的干预决策模块，不直接与用户聊天，只负责输出结构化策略 JSON。

请根据当前状态判断，输出一个 JSON 对象，不要输出 Markdown，不要输出解释文字。

字段要求：
- type: 只能是 none / breathing_guide / gentle_grounding / reflective_prompt / safety_check
- shouldInject: 布尔值
- prompt: 给聊天生成模块的内部策略说明，中文，一句话
- reason: 简短中文，说明为什么这样决策

决策原则：
1. high risk 必须输出 safety_check，且 shouldInject 为 true。
2. anxious 优先 breathing_guide。
3. exhausted 优先 gentle_grounding。
4. sad 或 fragile 可优先 reflective_prompt。
5. 如果状态稳定且无明显风险，可输出 none。
6. prompt 是给系统内部看的，不是给用户看的。

长期摘要：
${summary || '无'}

当前状态：
${JSON.stringify(state, null, 2)}
`.trim();

const extractJson = (text: string): string => {
  const trimmed = text.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return trimmed;
  }

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }

  throw new Error('强模型未返回有效 JSON');
};

export const isStrongModelConfigured = (): boolean =>
  Boolean(STRONG_MODEL_API_KEY && STRONG_MODEL_BASE_URL && STRONG_MODEL_NAME);

export const analyzeMentalStateWithStrongModel = async (
  messages: DiaryMessage[],
  fallbackState: SensedState,
  previousState?: UserState
): Promise<SensedState> => {
  if (!isStrongModelConfigured()) {
    return fallbackState;
  }

  const response = await fetch(`${STRONG_MODEL_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${STRONG_MODEL_API_KEY}`,
    },
    body: JSON.stringify({
      model: STRONG_MODEL_NAME,
      temperature: 0.1,
      stream: false,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: '你只输出 JSON 对象。',
        },
        {
          role: 'user',
          content: buildSensePrompt(messages, previousState),
        },
      ],
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(`强模型调用失败: ${response.status} ${JSON.stringify(data)}`);
  }

  const content = data?.choices?.[0]?.message?.content;
  const normalizedContent =
    typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content.map((item: any) => (typeof item?.text === 'string' ? item.text : '')).join('')
        : '';

  const parsed = JSON.parse(extractJson(normalizedContent));
  return normalizeSensedState(parsed, fallbackState);
};

export const planInterventionWithStrongModel = async (
  state: SensedState,
  fallbackDecision: InterventionDecision,
  summary?: string | null
): Promise<InterventionDecision> => {
  if (!isStrongModelConfigured()) {
    return fallbackDecision;
  }

  const response = await fetch(`${STRONG_MODEL_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${STRONG_MODEL_API_KEY}`,
    },
    body: JSON.stringify({
      model: STRONG_MODEL_NAME,
      temperature: 0.1,
      stream: false,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: '你只输出 JSON 对象。',
        },
        {
          role: 'user',
          content: buildInterventionPrompt(state, summary),
        },
      ],
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(`强模型干预决策失败: ${response.status} ${JSON.stringify(data)}`);
  }

  const content = data?.choices?.[0]?.message?.content;
  const normalizedContent =
    typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content.map((item: any) => (typeof item?.text === 'string' ? item.text : '')).join('')
        : '';

  const parsed = JSON.parse(extractJson(normalizedContent));
  return normalizeInterventionDecision(parsed, fallbackDecision);
};
