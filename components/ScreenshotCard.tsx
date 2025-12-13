"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { MonitorPlay, Terminal, Loader2, Play } from "lucide-react"
import { useState, useRef, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { useSearchParams } from "next/navigation"

interface AnalysisLog {
    type: "log" | "error" | "action" | "analysis" | "visit";
    data: any;
    timestamp: number;
}

interface ScreenshotCardProps {
    onUrlVisited?: (url: string) => void;
}

export function ScreenshotCard({ onUrlVisited }: ScreenshotCardProps) {
  const searchParams = useSearchParams()
  const url = searchParams.get("url")
  const context = searchParams.get("context")

  const [isRunning, setIsRunning] = useState(false)
  const [logs, setLogs] = useState<AnalysisLog[]>([])
  const [currentImage, setCurrentImage] = useState<string | null>(null)
  
  const abortControllerRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  // Auto-scroll logs
  useEffect(() => {
    if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [logs])

  const stopAgent = () => {
      if (abortControllerRef.current) {
          abortControllerRef.current.abort();
          abortControllerRef.current = null;
          setIsRunning(false);
          setLogs(prev => [...prev, { type: "log", data: "Agent stopped by user.", timestamp: Date.now() }]);
      }
  };

  const startAgent = async () => {
    if (!url || isRunning) return
    setIsRunning(true)
    setLogs(prev => [...prev, { type: "log", data: "Agent starting...", timestamp: Date.now() }])
    
    abortControllerRef.current = new AbortController();

    try {
        const response = await fetch("/api/navigate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url, personaContext: context }),
            signal: abortControllerRef.current.signal
        })
        
        if (!response.ok || !response.body) throw new Error("Failed to connect to agent")
        
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = "";

        while (true) {
            const { done, value } = await reader.read()
            if (done) break
            
            buffer += decoder.decode(value, { stream: true });
            
            // Process complete lines
            const lines = buffer.split("\n");
            // Keep the last chunk as it might be incomplete (unless it ends with \n, then it's empty)
            buffer = lines.pop() || "";

            for (const line of lines) {
                if (!line.trim()) continue;
                try {
                    const msg = JSON.parse(line)
                    if (msg.type === "screenshot") {
                         // msg.data now contains { image, url, title, description, h1, timestamp }
                         setCurrentImage(msg.data.image)
                         try {
                             const stored = localStorage.getItem("treeminspls_screenshots");
                             const screenshots = stored ? JSON.parse(stored) : [];
                             // Store full metadata object
                             screenshots.push(msg.data); 
                             if (screenshots.length > 20) screenshots.shift(); // Keep last 20
                             localStorage.setItem("treeminspls_screenshots", JSON.stringify(screenshots));
                         } catch (e) { console.error("Snapshot storage error", e); }
                    } else if (msg.type === "visit") {
                         if (onUrlVisited) onUrlVisited(msg.data);
                    } else {
                         setLogs(prev => [...prev, { type: msg.type, data: msg.data, timestamp: Date.now() }]);
                         
                         // Persist critiques
                         if (msg.type === "analysis") {
                             try {
                                 const stored = localStorage.getItem("treeminspls_critiques");
                                 const critiques = stored ? JSON.parse(stored) : [];
                                 critiques.push({
                                     critique: msg.data.critique,
                                     reasoning: msg.data.reasoning, // Capture reasoning too
                                     timestamp: Date.now()
                                 });
                                 localStorage.setItem("treeminspls_critiques", JSON.stringify(critiques));
                             } catch (err) { console.error("Storage error", err); }
                         }
                    }
                } catch (e) {
                    console.error("Parse error", e);
                    // Don't crash, just log. 
                    // In a perfect world we might want to recover, but ignoring bad frames is okay for streaming.
                }
            }
        }
        
    } catch (e: any) {
        if (e.name === 'AbortError') return; // Expected on stop
        setLogs(prev => [...prev, { type: "error", data: e.message, timestamp: Date.now() }])
    } finally {
        setIsRunning(false)
        abortControllerRef.current = null;
    }
  }

  return (
    <Card className="h-full shadow-lg border-2 flex flex-col">
      <CardHeader className="border-b bg-muted/20 pb-3">
        <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
                <MonitorPlay className="w-5 h-5" />
                Visual Agent Verification
            </CardTitle>
            
             <div className="flex gap-2">
                {isRunning ? (
                    <Button size="sm" variant="destructive" onClick={stopAgent} className="gap-2">
                         <div className="w-3 h-3 bg-white rounded-sm" />
                         Stop Agent
                    </Button>
                ) : (
                    <Button size="sm" onClick={startAgent} disabled={!url} className="gap-2">
                        <Play className="w-3 h-3" />
                        Start Auto-Pilot
                    </Button>
                )}
            </div>

            {isRunning && (
                <div className="absolute right-32 flex items-center gap-2 text-primary text-sm font-medium animate-pulse">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Browsing...
                </div>
            )}
        </div>
      </CardHeader>
      
      <CardContent className="p-0 flex flex-col flex-1 h-[600px] overflow-hidden">
        {/* Viewport Area */}
        <div className="flex-1 bg-black/90 relative flex items-center justify-center p-4 border-b">
            {currentImage ? (
                <img 
                    src={`data:image/jpeg;base64,${currentImage}`} 
                    alt="Agent View" 
                    className="max-h-full max-w-full object-contain rounded border shadow-sm"
                />
            ) : (
                <div className="text-center text-muted-foreground space-y-2">
                    <MonitorPlay className="w-12 h-12 mx-auto opacity-20" />
                    <p className="text-sm">Agent Offline</p>
                </div>
            )}
        </div>

        {/* Log Console */}
        <div className="h-1/3 bg-muted/30 p-4 overflow-y-auto font-mono text-xs space-y-2" ref={scrollRef}>
             <div className="flex items-center gap-2 text-muted-foreground mb-2 sticky top-0 bg-background/5 p-1 backdrop-blur-sm">
                <Terminal className="w-3 h-3" /> Agent Logs
             </div>
             {logs.length === 0 && <p className="text-muted-foreground opacity-50">Waiting for agent to start...</p>}
             
             {logs.map((log, i) => (
                 <div key={i} className="flex gap-2 animate-in fade-in slide-in-from-left-1 duration-300">
                     <span className="text-muted-foreground/50 shrink-0">
                        {new Date(log.timestamp).toLocaleTimeString([], { hour12: false, minute:'2-digit', second:'2-digit'})}
                     </span>
                     <div className="break-words w-full">
                        {log.type === 'action' && <span className="text-blue-500 font-bold">➢ ACTION: </span>}
                        {log.type === 'error' && <span className="text-red-500 font-bold">✕ ERROR: </span>}
                        
                        {log.type === 'analysis' ? (
                            <div className="bg-primary/5 p-2 rounded border border-primary/10 mt-1">
                                <p className="font-semibold text-primary mb-1">🤖 Persona Critique:</p>
                                <p className="mb-2 italic opacity-80">"{log.data.critique}"</p>
                                {log.data.reasoning && <p className="text-[10px] opacity-60">Thought: {log.data.reasoning}</p>}
                            </div>
                        ) : (
                            <span>{typeof log.data === 'string' ? log.data : JSON.stringify(log.data)}</span>
                        )}
                     </div>
                 </div>
             ))}
        </div>
      </CardContent>
    </Card>
  )
}
