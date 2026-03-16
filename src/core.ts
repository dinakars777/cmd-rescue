import OpenAI from 'openai';
import pc from 'picocolors';

export interface DiagnosisResult {
  explanation: string;
  fixCommand: string | null;
}

export async function explainAndFixError(
  command: string,
  exitCode: number,
  output: string
): Promise<DiagnosisResult | null> {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    console.error(pc.red('\n✖ Error: OPENAI_API_KEY is not set.'));
    console.error(pc.gray('Please run: export OPENAI_API_KEY="your_api_key_here"\n'));
    return null;
  }

  const openai = new OpenAI({ apiKey });

  const systemPrompt = `
You are an expert developer debugging a terminal error.
The user ran a command that failed. Your goal is to:
1. Briefly explain what went wrong (1-2 sentences).
2. If there is a clear, actionable bash command to fix the issue, provide it.

Return a JSON object EXACTLY in this format:
{
  "explanation": "...",
  "fixCommand": "..." // or null if no clear fix exists
}
Make the explanation clear, calm, and concise. Do NOT include any markdown formatting around the JSON, just return raw JSON.`;

  const userPrompt = `Command executed: ${command}\nExit Code: ${exitCode}\nError Output:\n${output.slice(-2000)}`;

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ],
      temperature: 0,
      response_format: { type: 'json_object' }
    });

    const content = response.choices[0].message.content;
    if (!content) return null;

    const parsed = JSON.parse(content) as DiagnosisResult;
    return parsed;
  } catch (error: any) {
    console.error(pc.red('\n✖ Failed to reach OpenAI API: ' + error.message));
    return null;
  }
}
