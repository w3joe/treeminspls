"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Loader2 } from "lucide-react"

export function PersonaGenerator() {
  const router = useRouter()
  const [url, setUrl] = useState("")
  const [personaContext, setPersonaContext] = useState("")
  const [error, setError] = useState<string | null>(null)

  const handleAnalyze = () => {
    if (!url || !personaContext) {
      setError("Please provide both a URL and a persona context.")
      return
    }

    // Redirect to the result page with query params
    const params = new URLSearchParams({
      url,
      context: personaContext,
    })
    
    router.push(`/result?${params.toString()}`)
  }

  return (
    <div className="w-full max-w-2xl mx-auto p-4 space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>Persona Profiler</CardTitle>
          <CardDescription>
            Enter a website and a persona context to generate a detailed JSON profile.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="url">Website URL</Label>
            <Input
              id="url"
              placeholder="https://example.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="persona">Persona Context</Label>
            <Textarea
              id="persona"
              placeholder="e.g., A 30-year-old tech enthusiast looking for productivity tools..."
              value={personaContext}
              onChange={(e) => setPersonaContext(e.target.value)}
            />
          </div>
          {error && <p className="text-destructive text-sm">{error}</p>}
        </CardContent>
        <CardFooter>
          <Button onClick={handleAnalyze} className="w-full">
            Analyze Persona
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
