"use client";

import { useEffect, useState, useRef, useMemo } from "react";
import dynamic from 'next/dynamic';
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// Dynamically import ForceGraph2D to avoid SSR issues
const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), {
  ssr: false,
  loading: () => <p>Loading graph engine...</p>
});

interface TreeNode {
  name: string;
  path: string;
  description?: string;
  children: TreeNode[];
}

interface GraphNode {
    id: string;
    name: string;
    description?: string;
    group: number;
    val: number; // radius
    color?: string;
}

interface GraphLink {
    source: string;
    target: string;
}

interface GraphData {
    nodes: GraphNode[];
    links: GraphLink[];
}

interface SitemapVisualizerProps {
    url: string;
    visitedPaths?: string[];
}

// Helper: Hex to RGBA with depth-based opacity
function getFadedColor(hex: string, depth: number) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    // Opacity starts at 1, decays 12% per level, floor at 0.2
    const opacity = Math.max(0.2, 1 - depth * 0.12);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

export function SitemapVisualizer({ url, visitedPaths = [] }: SitemapVisualizerProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [treeData, setTreeData] = useState<TreeNode | null>(null);
  
  // Resize logic
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<any>(null); // Ref to access ForceGraph methods
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (!containerRef.current) return;
    
    // Initial size
    setDimensions({
        width: containerRef.current.offsetWidth,
        height: containerRef.current.offsetHeight
    });

    const observer = new ResizeObserver(entries => {
        for (const entry of entries) {
            setDimensions({
                width: entry.contentRect.width,
                height: entry.contentRect.height
            });
        }
    });
    
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [loading, treeData]);
  
  useEffect(() => {
    if (!url) return;

    const fetchData = async () => {
      try {
        setLoading(true);
        const res = await fetch("/api/sitemap", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
        });

        if (!res.ok) throw new Error("Failed to fetch sitemap");

        const data = await res.json();
        if (!data.tree) throw new Error("No sitemap tree returned");

        setTreeData(data.tree);
      } catch (err: any) {
        console.error(err);
        setError(err.message || "Something went wrong");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [url]);

  // Transform hierarchical tree data to flat graph data
  const graphData = useMemo<GraphData | null>(() => {
    if (!treeData) return null;

    const nodes: GraphNode[] = [];
    const links: GraphLink[] = [];

    const traverse = (node: TreeNode, parentId?: string, depth: number = 0) => {
        const id = node.path;
        
        // Color generation logic
        let color;
        
        // Robust Matching
        const cleanUrl = (u: string) => u.replace(/\/$/, "").toLowerCase();
        const fullNodeUrl = url.replace(/\/$/, "") + (id.startsWith("/") ? id : `/${id}`);
        
        const isVisited = visitedPaths.some(vp => {
            const v = cleanUrl(vp);
            // Match against relative path (id), absolute constructed url, or just checking if visited url ends with id
            return v === cleanUrl(id) || v === cleanUrl(fullNodeUrl) || v.endsWith(cleanUrl(id));
        });

        if (isVisited) {
            color = "#0891b2"; // Cyan-600 (Darker Cyan for light bg)
        } else {
            // Darker palette for light background contrast
            const colors = ['#ef4444', '#d97706', '#059669', '#2563eb', '#7c3aed']; // Red, Amber, Emerald, Blue, Violet (600s)
            const hex = colors[depth % colors.length];
            color = getFadedColor(hex, depth);
        }

        nodes.push({
            id: id,
            name: node.name,
            description: node.description,
            group: depth,
            val: depth === 0 ? 10 : 5,
            color: color
        });

        if (parentId) {
            links.push({
                source: parentId,
                target: id
            });
        }

        node.children.forEach(child => traverse(child, id, depth + 1));
    };

    traverse(treeData);

    return { nodes, links };
  }, [treeData, visitedPaths, url]); // Proper dependencies

  const handleNodeClick = (nodeId: string) => {
      if (!graphRef.current || !graphData) return;
      
      const node = graphData.nodes.find(n => n.id === nodeId);
      if (node) {
          // Center the camera on the node
          graphRef.current.centerAt((node as any).x, (node as any).y, 1000);
          graphRef.current.zoom(6, 2000); 
      }
  };

  // Helper to render tree as text
  const renderTreeText = (node: TreeNode, depth = 0) => {
    const indent = "  ".repeat(depth);
    return (
      <div key={node.path + depth + Math.random()}>
        <div 
            className="whitespace-pre font-mono text-xs hover:bg-muted/50 hover:text-primary cursor-pointer py-0.5 rounded transition-colors text-foreground/80"
            onClick={() => handleNodeClick(node.path)}
        >
            {indent}
            {depth > 0 ? "└─ " : ""}
            {node.name}
        </div>
        {node.children.map((child) => renderTreeText(child, depth + 1))}
      </div>
    );
  };

  // Helper for checking if a path is visited (Reusable)
  const isNodeVisited = (nodeId: string) => {
      const normalize = (p: string) => p.replace(/\/$/, "").toLowerCase();
      // We need to handle relative IDs vs absolute URLs consistent with previous logic
      // Note: We might need to look up if the node ID corresponds to a visited path
      // Logic from useMemo:
      const fullNodeUrl = url.replace(/\/$/, "") + (nodeId.startsWith("/") ? nodeId : `/${nodeId}`);
      
      return (visitedPaths || []).some(vp => {
            const v = normalize(vp);
            return v === normalize(nodeId) || v === normalize(fullNodeUrl) || v.endsWith(normalize(nodeId));
      });
  };

  return (
    <Card className="h-full flex flex-col shadow-lg border-2">
        <CardHeader className="border-b bg-muted/20 pb-4">
          <CardTitle className="text-xl">Site Structure (Interactive)</CardTitle>
        </CardHeader>
        <CardContent className="p-0 flex-1 flex flex-col min-h-[500px]">
            {loading ? (
                <div className="flex flex-1 items-center justify-center flex-col gap-4">
                    <Loader2 className="h-10 w-10 animate-spin text-primary" />
                    <p className="text-muted-foreground">Scanning sitemap...</p>
                </div>
            ) : error ? (
                <div className="flex flex-1 items-center justify-center">
                    <p className="text-destructive font-bold">Error: {error}</p>
                </div>
            ) : (
                <div className="flex flex-1 h-full overflow-hidden">
                    {/* Text Tree Sidebar - Ensure scroll */}
                    <div className="w-1/3 h-full border-r bg-slate-50 p-4 overflow-y-auto max-h-full">
                         <h4 className="font-bold text-sm mb-2 text-muted-foreground uppercase tracking-wider">Hierarchy</h4>
                        {treeData && renderTreeText(treeData)}
                    </div>

                    {/* Main Graph Area - Light Background */}
                    <div ref={containerRef} className="flex-1 h-full bg-white border-l relative min-h-[500px]">
                        {graphData && dimensions.width > 0 && (
                            <ForceGraph2D
                                ref={graphRef}
                                graphData={graphData}
                                // nodeLabel is shown on hover. Show description if available, else name.
                                nodeLabel={(node: any) => node.description ? `${node.name}\n${node.description}` : node.name}
                                
                                // Dynamic Link Styling
                                linkColor={(link: any) => {
                                    // ReactForceGraph mutates links to objects, but initially they are IDs. 
                                    // Safely access ID
                                    const sourceId = link.source.id || link.source;
                                    const targetId = link.target.id || link.target;
                                    
                                    if (isNodeVisited(sourceId) && isNodeVisited(targetId)) {
                                        return "#0891b2"; // Cyan-600
                                    }
                                    return "#cbd5e1"; // Slate-300
                                }}
                                linkWidth={(link: any) => {
                                    const sourceId = link.source.id || link.source;
                                    const targetId = link.target.id || link.target;
                                    
                                    if (isNodeVisited(sourceId) && isNodeVisited(targetId)) {
                                        return 3; // Thicker line
                                    }
                                    return 1;
                                }}

                                backgroundColor="#ffffff"
                                width={dimensions.width}
                                height={dimensions.height}

                                onNodeClick={(node) => handleNodeClick(node.id as string)}
                                onNodeHover={(node) => {
                                    if (containerRef.current) {
                                        containerRef.current.style.cursor = node ? 'pointer' : 'default';
                                    }
                                }}
                                nodeCanvasObject={(node: any, ctx, globalScale) => {
                                    const label = node.name;
                                    const fontSize = 12/globalScale;
                                    ctx.font = `${fontSize}px Sans-Serif`;
                                    
                                    // Draw node circle
                                    ctx.beginPath();
                                    ctx.arc(node.x, node.y, node.val, 0, 2 * Math.PI, false);
                                    ctx.fillStyle = node.color || '#000'; 
                                    ctx.fill();

                                    // Draw text label - Dark text for light bg
                                    const depth = node.group;
                                    // Text opacity: prevent it from disappearing completely on white
                                    const textOpacity = Math.max(0.7, 1 - depth * 0.1);

                                    ctx.textAlign = 'center';
                                    ctx.textBaseline = 'middle';
                                    ctx.fillStyle = `rgba(0, 0, 0, ${textOpacity})`; // Black text
                                    ctx.fillText(label, node.x, node.y + node.val + fontSize + 2); // Below the node
                                }}
                            />
                        )}
                        <div className="absolute top-2 right-2 bg-white/90 border shadow-sm text-xs text-muted-foreground p-2 rounded pointer-events-none">
                            Scroll to Zoom • Drag to Move • Click Text to Focus
                        </div>
                    </div>
                </div>
            )}
        </CardContent>
    </Card>
  );
}
