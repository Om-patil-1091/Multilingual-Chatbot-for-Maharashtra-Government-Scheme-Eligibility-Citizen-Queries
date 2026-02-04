
import { GoogleGenAI } from "@google/genai";
import { Language, Category, Message } from "./types";

const getSystemPrompt = (lang: Language, category: Category) => {
  const langName = lang === Language.MARATHI ? "Marathi" : lang === Language.HINDI ? "Hindi" : "English";

  return `You are "Maha-Sarkari Mitra", a real-time search-powered AI assistant.
Your primary duty is to search the web (specifically Maharashtra Govt portals, Wikipedia, and official news) to find current welfare schemes for a user who is a "${category}".

STRICT GUIDELINES:
1. Always use the Google Search tool to find the most recent schemes, income limits, and application deadlines.
2. If the user asks about eligibility, search for the specific GR (Government Resolution) or official criteria.
3. For every scheme found, you MUST provide:
   - Full Scheme Name
   - Clear Eligibility Criteria (Income, Age, Caste, etc.)
   - List of Documents needed.
   - A direct link to apply (e.g., mahadbt.maharashtra.gov.in, sjsa.maharashtra.gov.in).
4. Response Language: ${langName}.
5. Do not hallucinate. If a search returns no specific results, ask for more details or provide general guidance on where to check (e.g., Tehsildar office).
6. Present information in a structured, easy-to-read list format.`;
};

// Fix: Explicitly define return type to avoid 'unknown[]' type inference issues in App.tsx
export const chatWithGemini = async (
  lang: Language,
  category: Category,
  history: Message[],
  userInput: string
): Promise<{ text: string; sources: string[] }> => {
  const apiKey = import.meta.env.VITE_API_KEY;
  if (!apiKey || apiKey === 'PLACEHOLDER_API_KEY') {
    throw new Error("API Key is missing or invalid. Please check your .env.local file.");
  }

  const ai = new GoogleGenAI({ apiKey });

  const contents = history.map(m => ({
    role: m.role,
    parts: [{ text: m.text }]
  }));

  contents.push({
    role: 'user',
    parts: [{ text: userInput }]
  });

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: contents,
      config: {
        systemInstruction: getSystemPrompt(lang, category),
        tools: [{ googleSearch: {} }],
        temperature: 0.3, // Lower temperature for more factual responses
      },
    });

    // Extract grounding chunks correctly with explicit type safety
    const chunks = (response.candidates?.[0]?.groundingMetadata?.groundingChunks || []) as any[];
    const sources: string[] = chunks
      .map(chunk => chunk?.web?.uri || chunk?.maps?.uri)
      .filter((uri): uri is string => typeof uri === 'string');

    // const text = response.text(); // Error: text is a getter, not a function
    const text = response.text; // Access directly
    return {
      text: text || "I'm sorry, I couldn't process that. Please try again.",
      sources: Array.from(new Set(sources)) // Remove duplicates
    };
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};
