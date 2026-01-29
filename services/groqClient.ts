import { Groq } from 'groq-sdk';

type Message = {
  role: 'user' | 'assistant' | 'system';
  content: string;
};

type GenerateTextOptions = {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  system?: string;
  messages?: Message[];
  prompt?: string;
};

export class GroqClient {
  private client: Groq;
  private defaultModel: string;

  constructor(apiKey: string, defaultModel: string = 'llama-3.3-70b-versatile') {
    if (!apiKey) {
      throw new Error('GROQ_API_KEY is not set');
    }
    this.client = new Groq({ apiKey });
    this.defaultModel = defaultModel;
  }

  async generateText({
    model = this.defaultModel,
    temperature = 0.3,
    maxTokens = 2048,
    system = '',
    messages = [],
    prompt = '',
  }: GenerateTextOptions = {}) {
    try {
      const chatMessages: Message[] = [];
      
      if (system) {
        chatMessages.push({ role: 'system', content: system });
      }
      
      if (prompt) {
        chatMessages.push({ role: 'user', content: prompt });
      } else if (messages.length > 0) {
        chatMessages.push(...messages);
      } else {
        throw new Error('Either prompt or messages must be provided');
      }

      const response = await this.client.chat.completions.create({
        model,
        messages: chatMessages as any, // Type assertion needed due to slight type differences
        temperature,
        max_tokens: maxTokens,
      });

      return {
        text: response.choices[0]?.message?.content || '',
        usage: response.usage,
      };
    } catch (error: any) {
      console.error('Groq API error:', error);
      throw new Error(`Groq API error: ${error.message}`);
    }
  }

  async streamText(options: GenerateTextOptions) {
    const { model = this.defaultModel, temperature = 0.3, maxTokens = 2048, messages = [] } = options;
    
    try {
      const stream = await this.client.chat.completions.create({
        model,
        messages: messages as any,
        temperature,
        max_tokens: maxTokens,
        stream: true,
      });

      return { stream };
    } catch (error: any) {
      console.error('Groq streaming error:', error);
      throw new Error(`Groq streaming error: ${error.message}`);
    }
  }
}

// Singleton instance
export const groqClient = new GroqClient(process.env.GROQ_API_KEY || '');
