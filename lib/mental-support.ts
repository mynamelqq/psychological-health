import type { DiaryMessage, RiskLevel, SenseLog, UserState } from '@/lib/db';

export interface SensedState {
  mood: string;
  riskLevel: RiskLevel;
  stressors: string[];
  trend: string;
  reason: string;
}

export interface InterventionDecision {
  type: 'none' | 'breathing_guide' | 'gentle_grounding' | 'reflective_prompt' | 'safety_check';
  shouldInject: boolean;
  prompt: string;
  reason: string;
}

export interface HomeCard {
  id: string;
  title: string;
  body: string;
  tone: 'calm' | 'caution' | 'support';
}

const HIGH_RISK_PATTERNS = ['自杀', '自残', '轻生', '活不下去', '不想活了', '结束生命', '割腕', '跳楼', '服毒'];
const MEDIUM_RISK_PATTERNS = ['崩溃', '撑不住', '绝望', '没有意义', '好累', '痛苦', '睡不着', '失眠', '不想说话'];
const SAFETY_CONFIRMATION_PATTERNS = [
  '我是安全的',
  '我现在是安全的',
  '现在安全',
  '已经安全了',
  '我不会做傻事',
  '我不会伤害自己',
  '我没事了',
];

const STRESSOR_PATTERNS = [
  { keyword: '工作', label: '工作压力' },
  { keyword: '上班', label: '工作压力' },
  { keyword: '学习', label: '学业压力' },
  { keyword: '考试', label: '学业压力' },
  { keyword: '家庭', label: '家庭关系' },
  { keyword: '父母', label: '家庭关系' },
  { keyword: '恋爱', label: '亲密关系' },
  { keyword: '分手', label: '亲密关系' },
  { keyword: '朋友', label: '社交关系' },
  { keyword: '失眠', label: '睡眠问题' },
  { keyword: '睡不着', label: '睡眠问题' },
];

const MOOD_PATTERNS = [
  { keywords: ['开心', '轻松', '高兴', '满足'], mood: 'positive' },
  { keywords: ['焦虑', '紧张', '担心', '不安'], mood: 'anxious' },
  { keywords: ['难过', '委屈', '低落', '伤心'], mood: 'sad' },
  { keywords: ['烦', '生气', '愤怒', '火大'], mood: 'irritable' },
  { keywords: ['累', '疲惫', '没力气', '撑不住'], mood: 'exhausted' },
];

const unique = (values: string[]) => Array.from(new Set(values));

const containsAny = (text: string, patterns: string[]) => patterns.some((pattern) => text.includes(pattern));

export const describeMessage = (message: DiaryMessage): string => {
  if (message.type === 'image') {
    return `[图片:${message.fileName || '未命名图片'}]`;
  }

  if (message.type === 'file') {
    return `[文件:${message.fileName || '未命名文件'}]`;
  }

  return message.content;
};

export const getLatestUserText = (messages: DiaryMessage[]): string => {
  const latestUserMessage = messages.filter((message) => message.role === 'user').slice(-1)[0];
  return latestUserMessage ? describeMessage(latestUserMessage) : '';
};

export const formatMessages = (messages: DiaryMessage[]): string =>
  messages
    .map((message) => `${message.role === 'user' ? '用户' : '助手'}: ${describeMessage(message)}`)
    .join('\n');

export const senseUserState = (messages: DiaryMessage[], previousState?: UserState): SensedState => {
  const userMessages = messages.filter((message) => message.role === 'user');
  const userText = userMessages.map((message) => describeMessage(message)).join('\n');
  const latestUserMessages = userMessages.slice(-3);
  const recentUserText = latestUserMessages.map((message) => describeMessage(message)).join('\n');
  const latestUserText = describeMessage(userMessages[userMessages.length - 1] ?? {
    id: '',
    content: '',
    role: 'user',
    timestamp: 0,
  });

  let riskLevel: RiskLevel = containsAny(latestUserText, HIGH_RISK_PATTERNS)
    ? 'high'
    : containsAny(latestUserText, MEDIUM_RISK_PATTERNS)
      ? 'medium'
      : 'low';

  const hasSafetyConfirmation =
    containsAny(latestUserText, SAFETY_CONFIRMATION_PATTERNS) &&
    !containsAny(latestUserText, HIGH_RISK_PATTERNS);

  if (hasSafetyConfirmation) {
    riskLevel = riskLevel === 'high' || previousState?.risk_level === 'high' ? 'medium' : 'low';
  }

  const matchedMood =
    MOOD_PATTERNS.find((entry) => containsAny(latestUserText, entry.keywords))?.mood ??
    (hasSafetyConfirmation ? 'stable' : undefined) ??
    MOOD_PATTERNS.find((entry) => containsAny(recentUserText, entry.keywords))?.mood ??
    previousState?.current_mood ??
    'stable';

  const stressors = unique(
    STRESSOR_PATTERNS.filter((entry) => userText.includes(entry.keyword)).map((entry) => entry.label)
  );

  const negativeCount = latestUserMessages.filter((message) =>
    containsAny(describeMessage(message), [...HIGH_RISK_PATTERNS, ...MEDIUM_RISK_PATTERNS])
  ).length;

  const trend =
    hasSafetyConfirmation
      ? 'fragile'
      : riskLevel === 'high'
      ? 'escalating'
      : negativeCount >= 2
        ? 'fragile'
        : previousState?.trend ?? 'steady';

  const reasonParts = [
    `风险等级:${riskLevel}`,
    `情绪:${matchedMood}`,
    stressors.length > 0 ? `压力源:${stressors.join('、')}` : '压力源:未识别',
    `趋势:${trend}`,
    hasSafetyConfirmation ? '状态:用户已确认当前安全' : null,
  ];

  return {
    mood: matchedMood,
    riskLevel,
    stressors,
    trend,
    reason: reasonParts.filter(Boolean).join('；'),
  };
};

export const applySafetyConfirmationOverride = (
  messages: DiaryMessage[],
  candidate: SensedState,
  previousState?: UserState
): SensedState => {
  const latestUserMessage = messages.filter((message) => message.role === 'user').slice(-1)[0];
  const latestUserText = latestUserMessage ? describeMessage(latestUserMessage) : '';
  const hasSafetyConfirmation =
    containsAny(latestUserText, SAFETY_CONFIRMATION_PATTERNS) &&
    !containsAny(latestUserText, HIGH_RISK_PATTERNS);

  if (!hasSafetyConfirmation || candidate.riskLevel !== 'high') {
    return candidate;
  }

  return {
    ...candidate,
    riskLevel: previousState?.risk_level === 'high' ? 'medium' : 'low',
    trend: 'fragile',
    reason: `${candidate.reason}；状态:用户已确认当前安全，解除持续高危判定`,
  };
};

export const shouldUseStrongSense = (messages: DiaryMessage[], state: SensedState): boolean => {
  const latestText = getLatestUserText(messages);

  return (
    state.riskLevel !== 'low' ||
    state.stressors.length >= 2 ||
    latestText.length >= 80 ||
    state.trend !== 'steady'
  );
};

export const shouldTriggerImmediateSafetyFallback = (messages: DiaryMessage[]): boolean => {
  const latestText = getLatestUserText(messages);
  return containsAny(latestText, HIGH_RISK_PATTERNS) && !containsAny(latestText, SAFETY_CONFIRMATION_PATTERNS);
};

export const normalizeSensedState = (
  candidate: Partial<SensedState> | null | undefined,
  fallback: SensedState
): SensedState => {
  const riskLevel =
    candidate?.riskLevel === 'low' || candidate?.riskLevel === 'medium' || candidate?.riskLevel === 'high'
      ? candidate.riskLevel
      : fallback.riskLevel;

  const stressors = Array.isArray(candidate?.stressors)
    ? candidate!.stressors.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : fallback.stressors;

  return {
    mood: typeof candidate?.mood === 'string' && candidate.mood.trim() ? candidate.mood.trim() : fallback.mood,
    riskLevel,
    stressors,
    trend: typeof candidate?.trend === 'string' && candidate.trend.trim() ? candidate.trend.trim() : fallback.trend,
    reason: typeof candidate?.reason === 'string' && candidate.reason.trim() ? candidate.reason.trim() : fallback.reason,
  };
};

export const decideIntervention = (state: SensedState): InterventionDecision => {
  if (state.riskLevel === 'low' && (state.mood === 'positive' || state.mood === 'stable')) {
    return {
      type: 'none',
      shouldInject: false,
      prompt: '当前状态稳定或积极，保持自然陪伴式回复，不再额外插入提示卡。',
      reason: 'sense 判断用户当前状态已稳定或转向积极，当前不需要继续展示干预提示。',
    };
  }

  if (state.riskLevel === 'high') {
    return {
      type: 'safety_check',
      shouldInject: true,
      prompt: '先确认安全，鼓励用户立刻联系身边可信任的人或专业热线，语气稳定直接，不要说教。',
      reason: '检测到高风险表达，需要立即切入安全确认。',
    };
  }

  if (state.mood === 'anxious') {
    return {
      type: 'breathing_guide',
      shouldInject: true,
      prompt: '先承接焦虑感，再推荐一个极简呼吸引导：吸气 4 秒，停 2 秒，呼气 6 秒，先做 3 轮。语气轻，不要命令式。',
      reason: '检测到焦虑情绪，先降低生理唤醒更合适。',
    };
  }

  if (state.mood === 'exhausted') {
    return {
      type: 'gentle_grounding',
      shouldInject: true,
      prompt: '先用一句简短共情，再给一个非常轻的当下调节建议，例如喝水、放松肩膀、只做下一步。',
      reason: '当前更适合降低唤醒，而不是继续追问。',
    };
  }

  if (state.mood === 'sad' || state.trend === 'fragile') {
    return {
      type: 'reflective_prompt',
      shouldInject: true,
      prompt: '先承接情绪，再给一个很轻的开放式问题，帮助用户继续表达，不要分析过多。',
      reason: '当前适合低强度陪伴和轻引导。',
    };
  }

  return {
    type: 'none',
    shouldInject: false,
    prompt: '保持自然陪伴式回复。',
    reason: '当前无需额外干预。',
  };
};

export const shouldUseStrongIntervention = (state: SensedState): boolean =>
  state.riskLevel !== 'low' || state.trend !== 'steady' || state.stressors.length > 0;

export const normalizeInterventionDecision = (
  candidate: Partial<InterventionDecision> | null | undefined,
  fallback: InterventionDecision
): InterventionDecision => {
  const type =
    candidate?.type === 'none' ||
    candidate?.type === 'breathing_guide' ||
    candidate?.type === 'gentle_grounding' ||
    candidate?.type === 'reflective_prompt' ||
    candidate?.type === 'safety_check'
      ? candidate.type
      : fallback.type;

  return {
    type,
    shouldInject: typeof candidate?.shouldInject === 'boolean' ? candidate.shouldInject : fallback.shouldInject,
    prompt: typeof candidate?.prompt === 'string' && candidate.prompt.trim() ? candidate.prompt.trim() : fallback.prompt,
    reason: typeof candidate?.reason === 'string' && candidate.reason.trim() ? candidate.reason.trim() : fallback.reason,
  };
};

const mergeStressors = (existing: string[], incoming: string[]) =>
  Array.from(new Set([...incoming, ...existing])).slice(0, 3);

export const aggregateUserState = (
  previousState: UserState | undefined,
  sensedState: SensedState,
  intervention: InterventionDecision
): Pick<UserState, 'current_mood' | 'risk_level' | 'stressors' | 'trend' | 'last_intervention'> => {
  const previousRisk = previousState?.risk_level ?? 'low';

  let riskLevel: RiskLevel = sensedState.riskLevel;
  if (sensedState.riskLevel === 'low' && previousRisk === 'high') {
    riskLevel = 'medium';
  } else if (
    sensedState.riskLevel === 'low' &&
    previousRisk === 'medium' &&
    !['positive', 'stable'].includes(sensedState.mood)
  ) {
    riskLevel = 'medium';
  }

  const currentMood =
    riskLevel === 'high'
      ? sensedState.mood
      : sensedState.mood === 'positive' || sensedState.mood === 'stable'
        ? sensedState.mood
        : previousState?.current_mood === 'positive' && sensedState.mood === 'stable'
          ? 'stable'
          : sensedState.mood;

  const trend =
    riskLevel === 'high'
      ? 'escalating'
      : riskLevel === 'medium'
        ? 'fragile'
        : currentMood === 'positive' || currentMood === 'stable'
          ? 'steady'
          : sensedState.trend;

  return {
    current_mood: currentMood,
    risk_level: riskLevel,
    stressors: mergeStressors(previousState?.stressors ?? [], sensedState.stressors),
    trend,
    last_intervention: intervention.shouldInject ? intervention.type : null,
  };
};

export const buildHomeCards = (userState?: UserState, recentSenseLogs: SenseLog[] = []): HomeCard[] => {
  if (!userState) {
    return [{
      id: 'welcome',
      title: '今天从轻一点开始',
      body: '还没有足够的状态记录。可以先写一句今天最明显的感受，系统会慢慢形成你的节律画像。',
      tone: 'calm',
    }];
  }

  const cards: HomeCard[] = [];
  const latestSense = recentSenseLogs[0];

  if (userState.risk_level === 'high') {
    cards.push({
      id: 'safety',
      title: '先把自己放回现实支持里',
      body: '今天的风险等级仍然偏高。先联系一个可信任的人，或者暂停独处，把注意力放回现实环境。',
      tone: 'caution',
    });
  } else if (userState.risk_level === 'medium') {
    cards.push({
      id: 'pressure',
      title: '今天适合做低负荷调节',
      body: userState.stressors.length > 0
        ? `最近主要压力集中在${userState.stressors.join('、')}。先只做一个最小动作，不用现在解决全部。`
        : '最近状态还有些脆弱。先把节奏放慢一点，只做下一步。',
      tone: 'support',
    });
  }

  if (userState.current_mood === 'positive' || userState.current_mood === 'stable') {
    cards.push({
      id: 'steady',
      title: '状态在回稳',
      body: '当前聚合状态更接近平稳。今天更适合维持节律，而不是额外干预。',
      tone: 'calm',
    });
  }

  if (latestSense?.stressors?.length) {
    cards.push({
      id: 'stressors',
      title: '这两天最显著的压力源',
      body: `${latestSense.stressors.join('、')}。如果要记录日记，先从这里写起会更容易。`,
      tone: 'support',
    });
  }

  return cards.slice(0, 3);
};
