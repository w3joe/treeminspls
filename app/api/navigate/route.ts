import { NextRequest, NextResponse } from "next/server";
import { chromium, Browser, Page } from "playwright";
import { ChatOllama } from "@langchain/ollama";
import { HumanMessage } from "@langchain/core/messages";

export const dynamic = 'force-dynamic';

interface NavigationRequest {
  url: string;
  personaContext: string;
}

// Helper to sanitize and resize image for LLM (if needed, but for now sending base64)
// LLMs usually handle base64 strings.

export async function POST(req: NextRequest) {
  try {
    const { url, personaContext }: NavigationRequest = await req.json();

    if (!url) {
      return NextResponse.json({ error: "URL is required" }, { status: 400 });
    }

    // Create a stream
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
        async start(controller) {
            let browser: Browser | null = null;
            let page: Page | null = null;

            const sendEvent = (type: string, data: any) => {
                const message = JSON.stringify({ type, data }) + "\n";
                controller.enqueue(encoder.encode(message));
            };

            try {
                sendEvent("log", "Initializing visual browser agent...");
                
                browser = await chromium.launch({ headless: true }); // Use headless: false for debugging if needed, but true for prod
                page = await browser.newPage();
                
                // Set viewport for consistent screenshots
                await page.setViewportSize({ width: 1280, height: 800 });

                await page.setViewportSize({ width: 1280, height: 800 });

                let currentUrl = url;
                const visitedUrls = new Set<string>(); // Track locally for hierarchy logic
                
                // maxSteps increased to allow for intermediate nodes traversal
                const maxSteps = 10; 

                for (let step = 1; step <= maxSteps; step++) {
                    // Update state
                    visitedUrls.add(currentUrl);
                    visitedUrls.add(currentUrl.replace(/\/$/, "")); // Normalize
                    
                    sendEvent("visit", currentUrl); 
                    sendEvent("log", `Step ${step}: Navigating to ${currentUrl}`);
                    
                    try {
                        await page.goto(currentUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
                         // Wait a bit for visuals to settle
                        await page.waitForTimeout(2000);
                    } catch (e: any) {
                        sendEvent("error", `Failed to load ${currentUrl}: ${e.message}`);
                        break;
                    }

                    // 1. Take Screenshot
                    const screenshotBuffer = await page.screenshot({ 
                        fullPage: true, 
                        type: 'jpeg', 
                        quality: 50 
                    });
                    const base64Image = screenshotBuffer.toString('base64');
                    
                    sendEvent("screenshot", base64Image);
                    sendEvent("log", "Analyzing page visuals...");

                    // 2. Get Interactable Elements (Links) for decision making
                    // This helps the LLM know what's actually clickable reliably
                    const links = await page.evaluate(() => {
                        return Array.from(document.querySelectorAll('a[href]'))
                            .map(a => ({
                                text: (a.textContent || '').trim().substring(0, 50),
                                href: (a as HTMLAnchorElement).href
                            }))
                            .filter(l => l.text.length > 0 && l.href.startsWith('http'))
                            .slice(0, 20); // Limit choices
                    });

                    // 3. Vision Analysis
                    const visionModel = new ChatOllama({
                        model: "qwen3-vl:8b-instruct", // Ensure this matches user's model
                        temperature: 0.2, // Be precise
                    });

                    const prompt = `
                        You are a website user with this persona: "${personaContext}".
                        You are looking at the page: ${currentUrl}.
                        
                        1. Provide a brief critique of this page's design and usability based on your persona.
                        2. Decide which link from the following list you would click next to continue navigating.
                        
                        Available Selection:
                        ${links.map((l, i) => `${i}. [${l.text}](${l.href})`).join('\n')}
                        
                        Return your response in JSON format:
                        {
                            "critique": "string",
                            "nextActionIndex": number (or -1 if none relevant),
                            "reasoning": "string"
                        }
                    `;

                    // Note: LangChain Multimodal handling
                    // Passing image content type based on LangChain Ollama specs
                     const message = new HumanMessage({
                        content: [
                            { type: "text", text: prompt },
                            {
                                type: "image_url",
                                image_url: `data:image/jpeg;base64,${base64Image}`,
                            },
                        ],
                    });

                    const aiResponse = await visionModel.invoke([message]);
                    // Parse response safely
                    const content = aiResponse.content.toString();
                    
                    // Simple parsing since model output might not be pure JSON
                    // We'll try to extract the JSON block
                    const jsonMatch = content.match(/\{[\s\S]*\}/);
                    let decision = { critique: content, nextActionIndex: -1, reasoning: "" };
                    
                    if (jsonMatch) {
                        try {
                            decision = JSON.parse(jsonMatch[0]);
                        } catch (e) { console.error("JSON Parse error", e)}
                    }

                    sendEvent("analysis", decision);

                    // 4. Navigate Next
                    if (decision.nextActionIndex >= 0 && decision.nextActionIndex < links.length) {
                        const nextLink = links[decision.nextActionIndex];
                        const targetUrl = nextLink.href;
                        
                        // HIERARCHY CHECK: Ensure no skipping of parent nodes
                        // 1. Get all ancestors of targetUrl
                        // 2. Filter out those that are already visited (using our tracking set implicitly via events? No, need local state)
                        // 3. If unvisited ancestors exist, override targetUrl to the shallowest one.
                        
                        // We need a local set of visited URLs since we can't query the frontend
                        // The 'visitedUrls' set must be maintained outside the loop? 
                        // Actually we can reconstruct it or just maintain it in the scope.
                        // Let's assume 'visitedUrls' is available (I will wrap the loop to init it).
                        
                        let nextUrlToVisit = targetUrl;
                        let interceptionReason = "";

                        try {
                            const targetObj = new URL(targetUrl);
                            const pathSegments = targetObj.pathname.split('/').filter(p => p);
                            
                            // Build ancestors: /, /a, /a/b for target /a/b/c
                            let checkPath = targetObj.origin; 
                            const ancestors = [];
                            
                            // Check root first if we aren't there? (Usually we start there)
                            
                            for (let i = 0; i < pathSegments.length - 1; i++) { // -1 because we don't count the target itself as an ancestor
                                checkPath = `${checkPath}/${pathSegments[i]}`;
                                ancestors.push(checkPath);
                            }

                            // Find the shallowest unvisited ancestor
                            // visitedUrls is a Set<string>
                            const unvisitedAncestor = ancestors.find(a => !visitedUrls.has(a) && !visitedUrls.has(a + "/"));
                            
                            if (unvisitedAncestor) {
                                nextUrlToVisit = unvisitedAncestor;
                                interceptionReason = `(Intercepted to enforce hierarchical visit to parent: ${unvisitedAncestor})`;
                            }

                        } catch (e) { console.error("Url parse error", e); }

                        sendEvent("action", `Clicking: ${nextLink.text} ${interceptionReason}`);
                        
                        // We treat the interception as a "visit" to that node
                        currentUrl = nextUrlToVisit;
                        // Events for 'visit' will happen at top of next loop
                        
                    } else {
                         sendEvent("log", "No relevant connection found. Ending session.");
                         break;
                    }
                }
                
                sendEvent("complete", "Session finished.");

            } catch (err: any) {
                console.error("Agent error:", err);
                sendEvent("error", err.message);
            } finally {
                if (browser) await browser.close();
                controller.close();
            }
        }
    });

    return new NextResponse(stream, {
        headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        },
    });

  } catch (error: any) {
     return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
