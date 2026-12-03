import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!geminiKey && !openaiKey) {
    return res.status(200).json({ useLocalFallback: true });
  }

  const { input, categories = [], todos = [], history = [] } = (req.body || {}) as {
    input?: string;
    categories?: string[];
    todos?: { id: string; title: string; dueDate: string; dueTime?: string; completed: boolean }[];
    history?: { sender: string; text: string }[];
  };

  if (!input?.trim()) {
    return res.status(400).json({ error: 'input is required' });
  }

  const systemPrompt = `You are Smarty, a friendly, intelligent personal assistant inside the SmartTodo app.
Categories available: ${categories.join(', ')}.
Recent tasks: ${JSON.stringify(todos.slice(0, 8))}.
Recent conversation: ${JSON.stringify(history.slice(-6))}.

Return ONLY valid JSON matching one of these actions:
1. {"type":"reply_only","reply":"..."} (for greetings, "okay thank you", thanks, small talk, questions, or summaries)
2. {"type":"ask_category","prompt":"<clean task text>","reply":"Which category should I assign ...?"} (ONLY if user clearly wants to create a task and didn't specify a category)
3. {"type":"create_task","title":"...","dueDate":"YYYY-MM-DD","dueTime":"HH:mm or null","category":"...","dailyRepeat":false,"tenMinBefore":true,"fiveMinBefore":true,"reply":"..."}
4. {"type":"update_task","todoId":"...","tenMinBefore":true,"fiveMinBefore":true,"reply":"..."}
5. {"type":"complete_task","todoId":"...","reply":"..."}
6. {"type":"delete_task","todoId":"...","reply":"..."}
7. {"type":"add_category","name":"...","reply":"..."}
8. {"type":"navigate","page":"dashboard|tasks|calendar|reminders|analytics|categories|settings","reply":"..."}
9. {"type":"theme","mode":"light|dark","reply":"..."}

Never create a task for conversational phrases like "okay thank you", "got it", "hello", or "this is not a task".`;

  try {
    if (geminiKey) {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              { role: 'user', parts: [{ text: `${systemPrompt}\n\nUser: ${input}` }] },
            ],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );
      if (r.ok) {
        const data = (await r.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) return res.status(200).json({ action: JSON.parse(rawText) });
      }
    }

    if (openaiKey) {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openaiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: input },
          ],
        }),
      });
      if (r.ok) {
        const data = (await r.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const rawText = data.choices?.[0]?.message?.content;
        if (rawText) return res.status(200).json({ action: JSON.parse(rawText) });
      }
    }
  } catch {
    // Fall back to local NLP classifier
  }

  return res.status(200).json({ useLocalFallback: true });
}
