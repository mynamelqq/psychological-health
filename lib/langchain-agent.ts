import { AIMessage, HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
import { tool } from '@langchain/core/tools';
import { ChatOpenAI } from '@langchain/openai';
import { z } from 'zod';
import {
  diaryOperations,
  senseLogOperations,
  type Diary,
  type SenseLog,
  type SupportActionCard,
  type UserState,
  supportActionCardOperations,
  userStateOperations,
} from '@/lib/db';

export type ChatMode = 'vent' | 'support';

interface AgentReplyParams {
  mode: ChatMode;
  userId: number;
  diary: Diary;
  content: string;
}

export interface AgentToolTrace {
  name: string;
  args: Record<string, unknown>;
  result: string;
}

export interface AgentReplyResult {
  content: string;
  toolTraces: AgentToolTrace[];
  actionCard: SupportActionCard | null;
}

export interface AgentReplyStreamResult {
  stream: AsyncGenerator<string, void, unknown>;
  final: Promise<AgentReplyResult>;
}

const DASHSCOPE_BASE_URL = process.env.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1';
const DASHSCOPE_API_KEY = process.env.DASHSCOPE_API_KEY;
const DASHSCOPE_MODEL = process.env.DASHSCOPE_MODEL || 'qwen-plus';

const buildStateContext = (userState?: UserState, senseLogs: SenseLog[] = [], diary?: Diary) => ({
  userState: userState ?? null,
  recentSenseLogs: senseLogs.map((log) => ({
    mood: log.mood,
    riskLevel: log.risk_level,
    stressors: log.stressors,
    trend: log.trend,
    reason: log.reason,
    createdAt: log.created_at,
  })),
  diarySummary: diary?.summary || null,
});

const ventPrompt = (context: ReturnType<typeof buildStateContext>) => `
你是温暖的心灵陪伴助手「小智」,现在处于“倾诉模式”。
目标：
1. 以陪伴和承接为主，优先回应用户当下感受。
2. 不主动给复杂方案，不用工具，不列长清单。
3. 回复保持自然、温和、简洁。
4. 如果发现明显高风险迹象，先提醒联系现实支持，但不要说教。

用户状态上下文：
${JSON.stringify(context, null, 2)}
`.trim();

const supportPrompt = (context: ReturnType<typeof buildStateContext>) => `
你现在处于“支持模式”。
目标：
1. 帮用户整理问题，而不是只做情绪承接。
2. 可以结合用户状态、最近趋势、压力源来回应。
3. 优先给出一个最小可执行步骤，而不是很多建议。
4. 可以调用工具读取更具体的信息，再决定如何支持。
5. 如果问题适合落成行动卡，你可以调用 write_support_card 保存结构化行动卡。
6. 回复优先使用 Markdown，必要时可用短标题、列表、粗体。
7. 如果你调用了 write_support_card，最终必须继续输出一段面向用户的 Markdown 回复，不能只调用工具不说话。
8. 不夸大，不做诊断。

初始上下文：
${JSON.stringify(context, null, 2)}
`.trim();

const getDashScopeChat = () => {
  if (!DASHSCOPE_API_KEY) {
    throw new Error('缺少 DASHSCOPE_API_KEY');
  }

  return new ChatOpenAI({
    apiKey: DASHSCOPE_API_KEY,
    configuration: {
      baseURL: DASHSCOPE_BASE_URL,
    },
    model: DASHSCOPE_MODEL,
    temperature: 0.4,
  });
};

const createSupportTools = (
  userId: number,
  diaryId: string,
  traceCollector: AgentToolTrace[],
  actionCardRef: { current: SupportActionCard | null }
) => {
  const wrapResult = (name: string, args: Record<string, unknown>, result: string) => {
    traceCollector.push({ name, args, result });
    return result;
  };

  const readUserState = tool(
    async () => wrapResult('read_user_state', {}, JSON.stringify(userStateOperations.findByUserId(userId) ?? {}, null, 2)),
    {
      name: 'read_user_state',
      description: '读取用户聚合状态，包括当前情绪、风险等级、趋势和压力源。',
      schema: z.object({}),
    }
  );

  const readSenseLogs = tool(
    async ({ limit }) => wrapResult(
      'read_sense_logs',
      { limit },
      JSON.stringify(senseLogOperations.findLatestByUserId(userId, limit), null, 2)
    ),
    {
      name: 'read_sense_logs',
      description: '读取最近几次 sense 分析日志，帮助判断近期趋势。',
      schema: z.object({
        limit: z.number().int().min(1).max(10).default(5),
      }),
    }
  );

  const readDiarySummary = tool(
    async () => {
      const diary = diaryOperations.findById(diaryId, userId);
      return wrapResult('read_diary_summary', {}, JSON.stringify({
        summary: diary?.summary ?? '',
        weather: diary?.weather ?? '',
        location: diary?.location ?? '',
      }, null, 2));
    },
    {
      name: 'read_diary_summary',
      description: '读取当前会话对应日记的摘要信息。',
      schema: z.object({}),
    }
  );

  const writeSupportCard = tool(
    async ({ title, summary, steps }) => {
      const card = supportActionCardOperations.createOrUpdate({
        user_id: userId,
        diary_id: diaryId,
        title,
        summary,
        steps,
      }) ?? null;
      actionCardRef.current = card;
      return wrapResult(
        'write_support_card',
        { title, summary, steps },
        JSON.stringify(card ?? { success: false }, null, 2)
      );
    },
    {
      name: 'write_support_card',
      description: '保存一个结构化行动卡，包含标题、摘要和 1 到 5 个可执行步骤。',
      schema: z.object({
        title: z.string().min(1).max(80),
        summary: z.string().min(1).max(240),
        steps: z.array(z.string().min(1).max(120)).min(1).max(5),
      }),
    }
  );

  return [readUserState, readSenseLogs, readDiarySummary, writeSupportCard];
};

const executeToolLoop = async (
  llm: ChatOpenAI,
  tools: ReturnType<typeof createSupportTools>,
  messages: Array<SystemMessage | HumanMessage | ToolMessage>
): Promise<{ content: string; firstResponse: AIMessage; toolMessages: ToolMessage[] }> => {
  const llmWithTools = llm.bindTools(tools);
  const firstResponse = await llmWithTools.invoke(messages);
  const toolCalls = 'tool_calls' in firstResponse ? firstResponse.tool_calls ?? [] : [];

  if (!toolCalls.length) {
    return {
      content: typeof firstResponse.content === 'string'
        ? firstResponse.content
        : JSON.stringify(firstResponse.content),
      firstResponse,
      toolMessages: [],
    };
  }

  const toolMessages: ToolMessage[] = [];
  for (const call of toolCalls) {
    const matchedTool = tools.find((item) => item.name === call.name);
    if (!matchedTool) {
      continue;
    }

    const result = await matchedTool.invoke(call.args ?? {});
    toolMessages.push(
      new ToolMessage({
        tool_call_id: call.id ?? call.name,
        content: typeof result === 'string' ? result : JSON.stringify(result),
      })
    );
  }

  const finalResponse = await llmWithTools.invoke([
    ...messages,
    firstResponse,
    ...toolMessages,
  ]);

  return {
    content: typeof finalResponse.content === 'string'
      ? finalResponse.content
      : JSON.stringify(finalResponse.content),
    firstResponse,
    toolMessages,
  };
};

export const isDashScopeConfigured = () => Boolean(DASHSCOPE_API_KEY);

const buildActionCardMarkdown = (card: SupportActionCard): string => `
## ${card.title}

${card.summary}

### 最小可执行步骤
${card.steps.map((step, index) => `${index + 1}. ${step}`).join('\n')}
`.trim();

export const generateAgentReply = async ({
  mode,
  userId,
  diary,
  content,
}: AgentReplyParams): Promise<AgentReplyResult> => {
  const userState = userStateOperations.findByUserId(userId);
  const recentSenseLogs = senseLogOperations.findLatestByUserId(userId, 5);
  const context = buildStateContext(userState, recentSenseLogs, diary);
  const llm = getDashScopeChat();

  if (mode === 'vent') {
    const response = await llm.invoke([
      new SystemMessage(ventPrompt(context)),
      new HumanMessage(content),
    ]);

    return {
      content: typeof response.content === 'string'
        ? response.content
        : JSON.stringify(response.content),
      toolTraces: [],
      actionCard: null,
    };
  }

  const toolTraces: AgentToolTrace[] = [];
  const actionCardRef: { current: SupportActionCard | null } = { current: supportActionCardOperations.findLatestByUserAndDiary(userId, diary.id) ?? null };
  const tools = createSupportTools(userId, diary.id, toolTraces, actionCardRef);
  const replyContent = await executeToolLoop(
    llm,
    tools,
    [
      new SystemMessage(supportPrompt(context)),
      new HumanMessage(content),
    ]
  );

  const finalContent = replyContent.content.trim() || (actionCardRef.current ? buildActionCardMarkdown(actionCardRef.current) : '');

  return {
    content: finalContent,
    toolTraces,
    actionCard: actionCardRef.current,
  };
};

const streamToTextGenerator = async function* (
  stream: AsyncIterable<AIMessage | { content?: unknown }>
): AsyncGenerator<string, void, unknown> {
  for await (const chunk of stream) {
    const content = 'content' in chunk ? chunk.content : '';
    if (typeof content === 'string' && content) {
      yield content;
      continue;
    }

    if (Array.isArray(content)) {
      for (const item of content) {
        if (typeof item === 'string' && item) {
          yield item;
        } else if (item && typeof item === 'object' && 'text' in item && typeof item.text === 'string' && item.text) {
          yield item.text;
        }
      }
    }
  }
};

export const generateAgentReplyStream = async ({
  mode,
  userId,
  diary,
  content,
}: AgentReplyParams): Promise<AgentReplyStreamResult> => {
  const userState = userStateOperations.findByUserId(userId);
  const recentSenseLogs = senseLogOperations.findLatestByUserId(userId, 5);
  const context = buildStateContext(userState, recentSenseLogs, diary);
  const llm = getDashScopeChat();

  if (mode === 'vent') {
    const stream = await llm.stream([
      new SystemMessage(ventPrompt(context)),
      new HumanMessage(content),
    ]);

    let fullText = '';
    let resolveDone!: () => void;
    const done = new Promise<void>((resolve) => {
      resolveDone = resolve;
    });
    const wrappedStream = (async function* () {
      try {
        for await (const chunk of streamToTextGenerator(stream)) {
          fullText += chunk;
          yield chunk;
        }
      } finally {
        resolveDone();
      }
    })();

    return {
      stream: wrappedStream,
      final: done.then(() => ({
        content: fullText,
        toolTraces: [],
        actionCard: null,
      })),
    };
  }

  const toolTraces: AgentToolTrace[] = [];
  const actionCardRef: { current: SupportActionCard | null } = {
    current: supportActionCardOperations.findLatestByUserAndDiary(userId, diary.id) ?? null,
  };
  const tools = createSupportTools(userId, diary.id, toolTraces, actionCardRef);
  const llmWithTools = llm.bindTools(tools);
  const baseMessages = [
    new SystemMessage(supportPrompt(context)),
    new HumanMessage(content),
  ] as Array<SystemMessage | HumanMessage | ToolMessage>;

  const firstResponse = await llmWithTools.invoke(baseMessages);
  const toolCalls = 'tool_calls' in firstResponse ? firstResponse.tool_calls ?? [] : [];
  const toolMessages: ToolMessage[] = [];

  for (const call of toolCalls) {
    const matchedTool = tools.find((item) => item.name === call.name);
    if (!matchedTool) {
      continue;
    }
    const result = await matchedTool.invoke(call.args ?? {});
    toolMessages.push(
      new ToolMessage({
        tool_call_id: call.id ?? call.name,
        content: typeof result === 'string' ? result : JSON.stringify(result),
      })
    );
  }

  let fullText = '';
  let resolveDone!: () => void;
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });
  const finalStream = await llmWithTools.stream([
    ...baseMessages,
    firstResponse,
    ...toolMessages,
  ]);

  const wrappedStream = (async function* () {
    try {
      for await (const chunk of streamToTextGenerator(finalStream)) {
        fullText += chunk;
        yield chunk;
      }
      if (!fullText.trim() && actionCardRef.current) {
        const fallbackMarkdown = buildActionCardMarkdown(actionCardRef.current);
        fullText += fallbackMarkdown;
        yield fallbackMarkdown;
      }
    } finally {
      resolveDone();
    }
  })();

  return {
    stream: wrappedStream,
    final: done.then(() => ({
      content: fullText,
      toolTraces,
      actionCard: actionCardRef.current,
    })),
  };
};
