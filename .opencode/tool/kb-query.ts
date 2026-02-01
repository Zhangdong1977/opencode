/// <reference path="../env.d.ts" />
import { tool } from "@opencode-ai/plugin"
import DESCRIPTION from "./kb-query.txt"

interface SearchResult {
  path: string
  startLine: number
  endLine: number
  score: number
  snippet: string
}

interface SearchResponse {
  results: SearchResult[]
  queryTime: number
  totalResults: number
}

async function searchKnowledgeBase(query: string, limit: number = 10): Promise<string> {
  const serviceUrl = process.env.RAG_MEMORY_SERVICE_URL || "http://localhost:3001"

  try {
    const response = await fetch(`${serviceUrl}/api/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, limit }),
    })

    if (!response.ok) {
      throw new Error(`rag-memory service error: ${response.status}`)
    }

    const data: SearchResponse = await response.json()

    if (data.totalResults === 0) {
      return "No relevant information found in knowledge base"
    }

    // 格式化结果
    const formatted = data.results.map((r, i) => {
      const score = Math.round(r.score * 100)
      return `[${i + 1}] ${r.path}:${r.startLine} (相关度: ${score}%)\n${r.snippet}`
    }).join("\n\n")

    return `Found ${data.totalResults} results (${data.queryTime}ms):\n\n${formatted}`

  } catch (error) {
    if (error instanceof Error && error.message.includes("ECONNREFUSED")) {
      return "Knowledge base service is currently unavailable"
    }
    throw error
  }
}

export default tool({
  description: DESCRIPTION,
  args: {
    query: tool.schema.string().describe("搜索查询文本，支持中英文"),
    limit: tool.schema.number().describe("返回结果的最大数量").default(10).max(50),
  },
  async execute(args) {
    return await searchKnowledgeBase(args.query, args.limit)
  },
})
