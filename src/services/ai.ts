export interface Goal {
  id: number;
  name: string;
  deadline: string;
  base_level?: string;
  target_score?: string;
  daily_time_minutes?: number;
  category?: string;
  roadmap_json?: string;
}

export interface Task {
  name: string;
  duration: number;
  quadrant: 1 | 2 | 3 | 4;
  resource?: {
    name: string;
    url: string;
    reason: string;
  };
}

export interface DailyPlan {
  ceoMessage: string;
  goals: { name: string; daysLeft: number }[];
  actionList: {
    highPriority: Task[];
    steadyProgress: Task[];
    quickClear: Task[];
  };
}

const apiBaseUrl = '/api/ai';

async function fetchAIEndpoint(endpoint: string, data: any): Promise<any> {
  try {
    const response = await fetch(`${apiBaseUrl}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `AI 服务请求失败: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error(`Error in ${endpoint}:`, error);
    throw error;
  }
}

export async function generateInitialPlan(goalDetails: any): Promise<any> {
  return fetchAIEndpoint('/generate-initial-plan', goalDetails);
}

export async function generateDailyPlan(
  mood: string,
  moodDescription: string,
  existingGoals: Goal[],
  pendingTasks: any[]
): Promise<DailyPlan> {
  return fetchAIEndpoint('/generate-daily-plan', {
    mood,
    moodDescription,
    existingGoals,
    pendingTasks
  });
}

export async function chatWithAI(message: string, history: { role: string; text: string }[]): Promise<string> {
  const result = await fetchAIEndpoint('/chat', {
    message,
    history
  });
  return result.response || "抱歉，我现在有点累了，稍后再聊吧。";
}

export async function generatePersonalizedTrends(persona: string): Promise<any[]> {
  if (!persona) return [];
  return fetchAIEndpoint('/generate-trends', { persona });
}
