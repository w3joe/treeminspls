import { PersonaGenerator } from "@/components/PersonaGenerator"
import { GitHubConnectButton } from "@/components/GitHubConnectButton"

export default function Home() {
  return (
    <main className="min-h-screen bg-background flex flex-col items-center py-12 relative">
      {/* GitHub Integration Button - Top Right */}
      <div className="absolute top-4 right-4">
        <GitHubConnectButton />
      </div>
      
      <div className="text-center space-y-4 mb-8">
        <h1 className="text-4xl font-extrabold tracking-tight lg:text-5xl">
          treeminspls
        </h1>
        <p className="text-muted-foreground">
          Instant Persona Analysis powered by AI
        </p>
      </div>
      <PersonaGenerator />
    </main>
  )
}
