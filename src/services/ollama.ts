export interface OllamaMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OllamaConfig {
  baseUrl: string;
  model: string;
  systemPrompt: string;
}

export interface OllamaToolDefinition {
  type: 'function';
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, any>;
  };
}

export interface OllamaToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: any;
  };
}

export class OllamaService {
  async chat(messages: OllamaMessage[], config: OllamaConfig, onChunk: (chunk: string) => void): Promise<void> {
    try {
      const response = await fetch(`${config.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: config.model,
          messages: messages,
          stream: true
        })
      });

      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.statusText}`);
      }

      if (!response.body) {
        throw new Error('No response body');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');
        
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const json = JSON.parse(line);
            if (json.message?.content) {
              onChunk(json.message.content);
            }
            if (json.done) return;
          } catch (e) {
            console.error('Error parsing JSON chunk', e);
          }
        }
      }
    } catch (error) {
      console.error("Ollama chat error:", error);
      throw error;
    }
  }

  async chatWithTools(messages: OllamaMessage[], config: OllamaConfig, tools: OllamaToolDefinition[], handleTool: (call: OllamaToolCall) => Promise<string>): Promise<OllamaMessage> {
    let convo = [...messages];

    while (true) {
      const response = await fetch(`${config.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: config.model,
          messages: convo,
          tools,
          stream: false
        })
      });

      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.statusText}`);
      }

      const data = await response.json();
      const message = data.message as any;

      if (message?.tool_calls?.length) {
        // append assistant tool call message
        convo.push({ role: 'assistant', content: '', tool_calls: message.tool_calls } as any);

        for (const call of message.tool_calls as OllamaToolCall[]) {
          const result = await handleTool(call);
          convo.push({
            role: 'tool',
            content: result,
            tool_call_id: call.id
          } as any);
        }
        continue; // ask model again with tool outputs
      }

      const assistantMsg: OllamaMessage = { role: 'assistant', content: message?.content ?? '' };
      return assistantMsg;
    }
  }
  
  async listModels(baseUrl: string): Promise<string[]> {
      try {
        const response = await fetch(`${baseUrl}/api/tags`);
        if (!response.ok) return [];
        const data = await response.json();
        return data.models.map((m: any) => m.name);
      } catch (e) {
          console.error("Failed to list models", e);
          return [];
      }
  }
}

export const ollamaService = new OllamaService();
