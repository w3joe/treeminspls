import { NextRequest, NextResponse } from "next/server";
import { ChatOllama } from "@langchain/ollama";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";

// Simple prompt template
const SYSTEM_PROMPT = `
You are an expert UX Researcher and Product Manager.
Your goal is to analyze a session of "Visual Feedback" where a persona navigated a website.
Reflect on the user's journey and critiques to provide actionable improvements.

You must accept a JSON input containing:
- Persona Description
- List of Critiques (with reasoning)

You must output a JSON object with this EXACT structure:
{
  "summary": {
    "ux_score": number (1-100),
    "strengths": ["string", "string"],
    "weaknesses": ["string", "string"],
    "narrative": "A short paragraph summarizing the user's experience."
  },
  "features": [
    {
      "title": "Short Feature Name",
      "description": "Why this fix is needed.",
      "spec": "Technical specification for a developer to implement this fix."
    },
    { "title": "...", "description": "...", "spec": "..." },
    { "title": "...", "description": "...", "spec": "..." }
  ]
}
Generate exactly 3 features.
`;

export async function POST(req: NextRequest) {
  try {
    const { critiques, persona } = await req.json();

    if (!critiques || critiques.length === 0) {
        return NextResponse.json({ error: "No critiques to analyze" }, { status: 400 });
    }

    const chatModel = new ChatOllama({
      model: "qwen3-vl:8b-instruct", // Consistent with other agents
      temperature: 0.3,
      format: "json", // Force JSON mode
    });

    const userMessage = `
    Persona: ${persona}
    
    Session Critiques:
    ${JSON.stringify(critiques, null, 2)}
    `;

    const response = await chatModel.invoke([
        new SystemMessage(SYSTEM_PROMPT),
        new HumanMessage(userMessage)
    ]);

    // Parse the JSON output
    const result = JSON.parse(response.content.toString());

    return NextResponse.json(result);

  } catch (error: any) {
    console.error("Synthesis Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
