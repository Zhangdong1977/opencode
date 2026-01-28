import { tool } from "@opencode-ai/plugin"

/**
 * Knowledge Base Query Tool
 * 知识库查询工具
 *
 * This tool queries the Neo4j knowledge base to retrieve relevant safety rules,
 * risk factors, and regulatory information for scene analysis.
 *
 * Implements requirement 3.2.2: Query knowledge base during scene analysis
 * to get relevant safety regulations and risk assessment information.
 */

/**
 * 检索到的知识节点
 */
interface KnowledgeNode {
  /** 节点ID */
  node_id: string
  /** 节点类型 */
  node_type: string
  /** 匹配分数 */
  score: number
  /** 内容 */
  content: {
    title?: string
    name?: string
    description?: string
    category?: string
    severity?: string
    code?: string
    requirement?: string
    [key: string]: any
  }
  /** 元数据 */
  metadata?: {
    source?: string
    standards?: string[]
    risk_factors?: string[]
    [key: string]: any
  }
}

export default tool({
  description: "查询安全知识库，获取与场景相关的安全规范、风险因素和法规引用。支持按类别筛选、设置结果数量限制和匹配阈值。返回相关的安全规则、标准、风险点和整改建议。",
  args: {
    query: tool.schema.string().describe("查询关键词或场景描述，例如：'电焊机'、'高处作业'、'未佩戴安全帽'"),
    category: tool.schema.enum([
      "all",
      "personal_protection",
      "equipment",
      "environment",
      "behavior",
      "high_altitude_work",
      "scaffolding",
      "temporary_electricity",
      "fire_safety",
      "blasting"
    ]).default("all").describe("知识类别筛选，默认为all查询所有类别"),
    limit: tool.schema.number().min(1).max(100).default(10).describe("返回结果数量限制（1-100）"),
    strategy: tool.schema.enum([
      "graph_only",
      "semantic_only",
      "hybrid_fusion",
      "hybrid_rerank"
    ]).default("hybrid_fusion").describe("检索策略：graph_only(仅图谱), semantic_only(仅语义), hybrid_fusion(混合融合), hybrid_rerank(混合重排序)"),
    match_threshold: tool.schema.number().min(0).max(1).default(0.6).describe("最低匹配分数阈值（0.0-1.0）")
  },
  async execute(args) {
    const apiGatewayUrl = process.env.API_GATEWAY_URL || 'http://localhost:1281'
    const apiEndpoint = `${apiGatewayUrl}/api/v1/knowledge/search`

    try {
      const response = await fetch(apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          query: args.query,
          category: args.category,
          limit: args.limit,
          strategy: args.strategy,
          match_threshold: args.match_threshold
        })
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`Knowledge base API error (${response.status}): ${errorText}`)
      }

      const apiResponse = await response.json()
      const results: KnowledgeNode[] = apiResponse.results || []

      if (results.length === 0) {
        return `未找到与"${args.query}"相关的安全规范。\n\n建议：\n- 尝试使用更通用的关键词\n- 检查类别筛选是否过于严格\n- 降低match_threshold值以获取更多结果`
      }

      let output = `找到 ${results.length} 条相关安全知识 (查询耗时: ${apiResponse.query_time_ms?.toFixed(1)}ms):\n\n`

      const groupedResults: Record<string, KnowledgeNode[]> = {}
      results.forEach(result => {
        const nodeType = result.node_type || 'Unknown'
        if (!groupedResults[nodeType]) {
          groupedResults[nodeType] = []
        }
        groupedResults[nodeType].push(result)
      })

      Object.entries(groupedResults).forEach(([nodeType, items]) => {
        const typeLabels: Record<string, string> = {
          'SafetyRule': '安全规则',
          'RiskFactor': '风险因素',
          'Violation': '违规行为',
          'PPEquipment': '个人防护用品',
          'Standard': '标准规范',
          'Mitigation': '整改措施'
        }

        output += `【${typeLabels[nodeType] || nodeType}】(${items.length}项)\n`

        items.forEach((item, index) => {
          const content = item.content
          const score = item.score ? ` [匹配度: ${(item.score * 100).toFixed(0)}%]` : ''

          output += `\n${index + 1}. ${content.title || content.name || '未命名'}${score}\n`

          if (content.code) {
            output += `   编号: ${content.code}\n`
          }

          if (content.category) {
            output += `   类别: ${content.category}\n`
          }

          if (content.severity) {
            const severityLabels: Record<string, string> = {
              'low': '低',
              'medium': '中',
              'high': '高',
              'critical': '严重'
            }
            output += `   风险等级: ${severityLabels[content.severity] || content.severity}\n`
          }

          if (content.description) {
            output += `   描述: ${content.description}\n`
          }

          if (content.requirement) {
            output += `   要求: ${content.requirement}\n`
          }

          if (item.metadata?.standards && item.metadata.standards.length > 0) {
            output += `   参考: ${item.metadata.standards.join(', ')}\n`
          }
        })

        output += '\n'
      })

      return output

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '未知错误'
      return `无法查询知识库: ${errorMessage}\n\n可能的原因:\n- 知识库服务未启动或不可访问\n- 网络连接问题\n- API端点配置错误\n\n请检查配置或稍后重试。`
    }
  }
})
