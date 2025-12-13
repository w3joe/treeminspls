"use client";

import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Copy, FileCode, Check } from "lucide-react"
import { useState } from "react"

interface FeatureProposalsProps {
    data: any;
}

export function FeatureProposals({ data }: FeatureProposalsProps) {
    if (!data) return <div className="animate-pulse h-full bg-muted/20 rounded-lg" />;
    if (data.error || !data.features) return null; // Hide if error (FeedbackSummary handles the msg)

    const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

    const handleCopy = (text: string, index: number) => {
        navigator.clipboard.writeText(text);
        setCopiedIndex(index);
        setTimeout(() => setCopiedIndex(null), 2000);
    };

    return (
        <div className="h-full flex flex-col gap-4 overflow-y-auto pr-1">
             <div className="flex items-center gap-2 mb-2">
                <FileCode className="w-5 h-5 text-indigo-600" />
                <h3 className="text-lg font-bold">Recommended Features</h3>
             </div>
             
             {data.features.map((feature: any, i: number) => (
                 <Card key={i} className="border-l-4 border-l-indigo-500 shadow-sm hover:shadow-md transition-shadow">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-base font-bold flex justify-between items-start">
                            {feature.title}
                            <span className="text-xs font-normal bg-indigo-50 text-indigo-700 px-2 py-1 rounded-full border border-indigo-100">
                                Priority High
                            </span>
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pb-3 text-sm text-muted-foreground">
                        <p className="mb-3">{feature.description}</p>
                        <div className="bg-slate-900 text-slate-50 p-3 rounded-md font-mono text-xs overflow-x-auto">
                            <div className="flex justify-between items-center mb-2 border-b border-slate-700 pb-1">
                                <span className="opacity-50">dev_spec.md</span>
                            </div>
                            <pre className="whitespace-pre-wrap">{feature.spec}</pre>
                        </div>
                    </CardContent>
                    <CardFooter className="pt-0">
                         <Button 
                            variant="outline" 
                            size="sm" 
                            className="w-full gap-2 hover:bg-indigo-50 hover:text-indigo-600 hover:border-indigo-200 transition-colors"
                            onClick={() => handleCopy(feature.spec, i)}
                        >
                            {copiedIndex === i ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            {copiedIndex === i ? "Copied to Clipboard" : "Copy Spec for AI Agent"}
                         </Button>
                    </CardFooter>
                 </Card>
             ))}
        </div>
    )
}
