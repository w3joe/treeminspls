"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { MonitorPlay, Loader2, Play } from "lucide-react"
import { Button } from "@/components/ui/button"

interface ScreenshotCardProps {
    currentImage: string | null;
    isRunning: boolean;
    onStart: () => void;
    hasUrl: boolean;
}

export function ScreenshotCard({ currentImage, isRunning, onStart, hasUrl }: ScreenshotCardProps) {

    return (
        <Card className="h-full shadow-lg border-2 flex flex-col overflow-hidden">
            <CardHeader className="border-b bg-muted/20 pb-3">
                <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2">
                        <MonitorPlay className="w-5 h-5" />
                        Visual Agent Verification
                    </CardTitle>

                    <div className="flex gap-2">
                        {/* Start button removed as it's auto-start now, or handled by parent if needed manually? 
                            Wait, the user only asked to move STOP button. 
                            Start button is effectively "Start Auto-Pilot" which is now auto.
                            If I remove onStop, I should probably keep onStart/manual start if user stopped it? 
                            The auto-start logic handles the initial start. 
                            If user stops it, they might want to restart?
                            The previous code had "Start Auto-Pilot" button if !isRunning.
                            Let's keep the Start button here for manual restart if needed, or remove it if we move ALL controls?
                            The request only said "move Stop agent button".
                            But if I move Stop to the bottom bar, it makes sense to have controls together?
                            However, let's stick to the request: "move the 'stop agent' button".
                            Wait, if I remove Stop button from here, where do I put the Start button?
                            If I move Stop button to bottom bar, I should arguably move Start button too or leave it.
                            If I leave Start button here, it's split controls.
                            Actually, looking at the code, if !isRunning, it shows Start button.
                            If I move Stop button, I must also handle the !isRunning state in the bottom bar OR leave Start here.
                            Let's assume we want to move the "Stop" control. 
                            But if I move Stop, I should probably handle the "Running" state indicator too?
                            Actually, simpler: Just remove the button group from header if we move controls to bottom?
                            But keeping "Browsing..." indicator is nice.
                            Let's remove the button group `div className="flex gap-2"` entirely from here 
                            and implement the buttons in page.tsx bottom bar.
                        */}
                    </div>

                    {isRunning && (
                        <div className="absolute right-32 flex items-center gap-2 text-primary text-sm font-medium animate-pulse">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Browsing...
                        </div>
                    )}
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
            </CardHeader>

            <CardContent className="p-0 flex flex-col flex-1 h-[600px] overflow-hidden">
                {/* Viewport Area */}
                <div className="flex-1 bg-black/90 relative flex items-start justify-center p-4 border-b overflow-y-auto">
                    {currentImage ? (
                        <img
                            src={`data:image/jpeg;base64,${currentImage}`}
                            alt="Agent View"
                            className="w-full object-contain rounded border shadow-sm"
                        />
                    ) : (
                        <div className="text-center text-muted-foreground space-y-2">
                            <MonitorPlay className="w-12 h-12 mx-auto opacity-20" />
                            <p className="text-sm">Agent Offline</p>
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
    )
}
