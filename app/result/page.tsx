"use client"

import { useSearchParams } from "next/navigation"
import { useEffect, useState, useRef, Suspense } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { SitemapVisualizer } from "@/components/SitemapVisualizer"
import { ScreenshotCard } from "@/components/ScreenshotCard"
import { ArrowRight, RotateCcw, User } from "lucide-react"
import { FeedbackSummary } from "@/components/FeedbackSummary"
import { FeatureProposals } from "@/components/FeatureProposals"
import { GitHubConnectButton } from "@/components/GitHubConnectButton"

function ResultContent() {
  const searchParams = useSearchParams()
  const url = searchParams.get("url")
  const context = searchParams.get("context")
  
  const [result, setResult] = useState("")
  const [isComplete, setIsComplete] = useState(false)
  const [step, setStep] = useState(1) // 1: Profile+Sitemap, 2: Sitemap+Agent, 3: Final Report
  const [visitedPaths, setVisitedPaths] = useState<string[]>([])
  const [synthesisData, setSynthesisData] = useState<any>(null)
  const [screenshots, setScreenshots] = useState<string[]>([])
  const [streamingText, setStreamingText] = useState("")
  const [isGeneratingFeatures, setIsGeneratingFeatures] = useState(false)
  const [expectedFeatureCount, setExpectedFeatureCount] = useState(3)
  const hasStarted = useRef(false)

  const handleUrlVisited = (visitedUrl: string) => {
      // Logic to ensure parent nodes are also marked as visited (No skipping)
      try {
          const urlObj = new URL(visitedUrl);
          const pathSegments = urlObj.pathname.split('/').filter(p => p);
          
          const pathsToAdd = [visitedUrl];
          
          // Reconstruct all parent paths
          // start with root
          let currentPath = urlObj.origin;
          pathsToAdd.push(currentPath); // Add root

          for (const segment of pathSegments) {
              currentPath = `${currentPath}/${segment}`;
              pathsToAdd.push(currentPath);
          }

          setVisitedPaths(prev => {
              const newPaths = [...prev];
              pathsToAdd.forEach(p => {
                  if (!newPaths.includes(p)) newPaths.push(p);
              });
              return newPaths;
          });

      } catch (e) {
          // Fallback for simple paths or invalid URLs
          if (!visitedPaths.includes(visitedUrl)) {
              setVisitedPaths(prev => [...prev, visitedUrl])
          }
      }
  }

  // Synthesis Effect - trigger when moving to step 3 (final report) with streaming
  useEffect(() => {
    if (step === 3 && !synthesisData) {
        const fetchSynthesis = async () => {
            try {
                const storedCritiques = localStorage.getItem("treeminspls_critiques")
                const critiques = storedCritiques ? JSON.parse(storedCritiques) : []

                const storedScreenshots = localStorage.getItem("treeminspls_screenshots")
                const images = storedScreenshots ? JSON.parse(storedScreenshots) : []
                
                // Keep images in state so we can display them
                setScreenshots(images);

                const res = await fetch("/api/synthesize", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ critiques, persona: result, images }) 
                })
                
                if (!res.ok || !res.body) {
                    console.error("Synthesis failed");
                    return;
                }

                // Handle streaming response
                const reader = res.body.getReader();
                const decoder = new TextDecoder();
                let buffer = "";
                let tempSummary: any = null;
                let tempFeatures: any[] = [];
                setIsGeneratingFeatures(true);

                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split("\n");
                    buffer = lines.pop() || "";

                    for (const line of lines) {
                        if (!line.trim()) continue;
                        
                        try {
                            const event = JSON.parse(line);
                            
                            if (event.type === "chunk") {
                                // Stream raw text chunks
                                setStreamingText(prev => prev + event.data);
                            } else if (event.type === "summary") {
                                tempSummary = event.data;
                                setStreamingText(""); // Clear streaming text
                                // Update state immediately with summary
                                setSynthesisData({ summary: tempSummary, features: tempFeatures });
                            } else if (event.type === "feature") {
                                tempFeatures.push(event.data);
                                // Update state with new feature
                                setSynthesisData({ summary: tempSummary, features: [...tempFeatures] });
                                // Check if all features are loaded
                                if (tempFeatures.length >= expectedFeatureCount) {
                                    setIsGeneratingFeatures(false);
                                }
                            } else if (event.type === "complete") {
                                // Final complete event
                                setSynthesisData(event.data);
                                setIsGeneratingFeatures(false);
                                // Clear storage after successful synthesis
                                localStorage.removeItem("treeminspls_critiques");
                                localStorage.removeItem("treeminspls_screenshots");
                            } else if (event.type === "status") {
                                console.log("Status:", event.data);
                            } else if (event.type === "error") {
                                console.error("Synthesis error:", event.data);
                                setIsGeneratingFeatures(false);
                            }
                        } catch (e) {
                            console.error("Parse error:", e);
                        }
                    }
                }
                
                setIsGeneratingFeatures(false);
            } catch (e) { console.error("Synthesis failed", e) }
        }
        fetchSynthesis()
    }
  }, [step, synthesisData, result])


  useEffect(() => {
    if (!url || !context || hasStarted.current) return

    const fetchData = async () => {
      hasStarted.current = true
      try {
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url, personaContext: context }),
        })

        if (!res.ok) throw new Error("Analysis failed")
        if (!res.body) throw new Error("No response body")

        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let done = false

        while (!done) {
          const { value, done: doneReading } = await reader.read()
          done = doneReading
          const chunkValue = decoder.decode(value)
          setResult((prev) => prev + chunkValue)
        }
        setIsComplete(true)
      } catch (error) {
        console.error(error)
        setResult("Error occurred during analysis. Please try again.")
        setIsComplete(true)
      }
    }

    fetchData()
  }, [url, context])


  return (
    <div className="w-full max-w-[95vw] mx-auto pb-12 overflow-hidden relative min-h-[800px]">
        
      {/* Container for sliding panes */}
      <div className="flex h-[750px] w-full relative">
        
        {/* Pane 1: Profile (Step 1 only) */}
        <div 
            className={`transition-all duration-700 ease-in-out absolute top-0 left-0 h-full ${
                step === 1 ? "w-1/2 opacity-100 z-10" : "w-0 opacity-0 -translate-x-full z-0 pointer-events-none"
            }`}
        >
            <div className="pr-6 h-full">
                <Card className="h-full shadow-lg border-2 flex flex-col">
                    <CardHeader className="border-b bg-muted/20">
                    <CardTitle className="flex items-center gap-2">
                        <User className="w-5 h-5 text-primary" />
                        Generated Profile
                        {!isComplete && <span className="animate-pulse text-primary text-xl">●</span>}
                    </CardTitle>
                    </CardHeader>
                    <CardContent className="p-6 font-mono text-sm leading-relaxed overflow-y-auto whitespace-pre-wrap flex-1">
                    {result || <span className="text-muted-foreground animate-pulse">Initializing AI agent...</span>}
                    </CardContent>
                </Card>
            </div>
        </div>

        {/* Pane 2: Sitemap (Step 1: Right, Step 2: Left, Step 3: Hidden) */}
        <div 
            className={`transition-all duration-700 ease-in-out absolute top-0 h-full ${
                step === 1 ? "w-1/2 left-1/2 opacity-100 z-10" : 
                step === 2 ? "w-1/2 left-0 opacity-100 z-10 pr-6" :
                "w-0 left-0 opacity-0 -translate-x-full z-0 pointer-events-none"
            }`}
        >
             <SitemapVisualizer url={url || ""} visitedPaths={visitedPaths} />
        </div>

        {/* Pane 3: Visual Agent (Step 2: Right only) */}
        <div 
            className={`transition-all duration-700 ease-in-out absolute top-0 h-full ${
                step === 2 ? "w-1/2 right-0 opacity-100 z-10 pl-6" : 
                "w-0 opacity-0 translate-x-full z-0 pointer-events-none"
            }`}
        >
             <div className="space-y-6 h-full">
                <ScreenshotCard onUrlVisited={handleUrlVisited} />
            </div>
        </div>

        {/* Pane 4: Final Report (Step 3: Full Width split in 2) */}
        <div 
             className={`transition-all duration-700 ease-in-out absolute top-0 left-0 w-full h-full flex gap-6 ${
                step === 3 ? "opacity-100 translate-x-0 z-20" : "opacity-0 translate-x-full z-0 pointer-events-none"
            }`}
        >
            {/* Simple Loading Overlay - Shows before any data arrives */}
            {step === 3 && !synthesisData && !streamingText && (
                <div className="absolute inset-0 z-50 bg-background flex items-center justify-center">
                    <div className="text-center space-y-6">
                        {/* Simple spinner */}
                        <div className="w-16 h-16 mx-auto border-4 border-muted border-t-indigo-600 rounded-full animate-spin"></div>
                        
                        {/* Text */}
                        <div className="space-y-2">
                            <h2 className="text-2xl font-bold text-foreground">
                                Generating Analysis
                            </h2>
                            <p className="text-muted-foreground">
                                Please wait...
                            </p>
                        </div>
                    </div>
                </div>
            )}
            
            <div className="w-1/2 h-full">
                <FeedbackSummary data={synthesisData} streamingText={streamingText} />
            </div>
            <div className="w-1/2 h-full relative">
                {isGeneratingFeatures && synthesisData?.features && (
                    <div className="absolute top-4 right-4 z-10 bg-indigo-600 text-white px-4 py-2 rounded-full text-xs font-bold shadow-lg flex items-center gap-2 animate-pulse">
                        <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent"></div>
                        Generating {synthesisData.features.length}/{expectedFeatureCount} features...
                    </div>
                )}
                <FeatureProposals data={synthesisData} images={screenshots} />
            </div>
        </div>

      </div>

      {/* Sticky Bottom Actions */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50">
        <div className="bg-background/80 backdrop-blur-md border shadow-2xl rounded-full px-8 py-3 flex items-center gap-4 transition-all hover:scale-105">
            <Button variant="outline" asChild size="lg" className="rounded-full">
                <Link href="/"><RotateCcw className="w-4 h-4 mr-2"/> New Analysis</Link>
            </Button>
            
            {step === 1 && (
                 <Button 
                    size="lg" 
                    className="rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white border-0"
                    onClick={() => setStep(2)}
                    disabled={!isComplete}
                >
                    Continue to Visual Agent <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
            )}

            {step === 2 && (
                 <>
                    <Button variant="ghost" onClick={() => setStep(1)} size="lg" className="rounded-full">
                        Back
                    </Button>
                    <Button 
                        size="lg" 
                        className="rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white border-0"
                        onClick={() => setStep(3)}
                    >
                        Generate Final Report <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                 </>
            )}
             
            {step === 3 && (
                <Button variant="ghost" onClick={() => setStep(2)} size="lg" className="rounded-full">
                    Back to Testing
                </Button>
            )}
        </div>
      </div>
    </div>
  )
}

export default function ResultPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center min-h-screen">Loading...</div>}>
      <div className="min-h-screen bg-background flex flex-col font-sans selection:bg-primary/20 pt-20">
        <header className="fixed top-0 left-0 right-0 border-b bg-background/95 backdrop-blur z-50 h-16 flex items-center justify-between px-8">
            <Link href="/" className="font-bold text-xl tracking-tighter flex items-center gap-2">
                <span className="bg-primary text-primary-foreground px-2 py-1 rounded text-sm">AI</span>
                treeminspls
            </Link>
            <GitHubConnectButton />
        </header>
        <ResultContent />
      </div>
    </Suspense>
  )
}
