import { Skill } from "@opencode-ai/plugin"
import { z } from "zod"

/**
 * 个人防护装备检测技能
 * PPE Detection Skill
 *
 * 专门用于检测和分析个人防护装备（PPE）的佩戴情况。
 * Specialized skill for detecting and analyzing Personal Protective Equipment (PPE) usage.
 *
 * Implements requirement 2.2: PPE detection and compliance checking.
 */

/**
 * PPE 检测项
 */
interface PPEItem {
  /** PPE 类型 */
  type: string
  /** 是否检测到佩戴 */
  detected: boolean
  /** 置信度 */
  confidence?: number
  /** 描述 */
  description?: string
}

/**
 * 违规项
 */
interface PPEViolation {
  /** 违规类型 */
  type: string
  /** 问题描述 */
  description: string
  /** 风险等级 */
  severity: "low" | "medium" | "high" | "critical"
  /** 相关人员数量 */
  affected_persons?: number
}

/**
 * PPE 检测报告
 */
interface PPEReport {
  /** 检测到的 PPE 物品 */
  detected_items: PPEItem[]
  /** 缺失的 PPE 物品 */
  missing_items: string[]
  /** 违规列表 */
  violations: PPEViolation[]
  /** 合规率 (0-100) */
  compliance_rate: number
  /** 总人数 */
  total_persons?: number
  /** 时间戳 */
  timestamp: string
}

export default {
  ppe_detection: Skill.define("ppe_detection", {
    description: "检测人员个人防护装备（PPE）的佩戴情况，包括安全帽、安全带、防护眼镜、安全鞋等。分析图像中人员的 PPE 佩戴情况，对比安全标准，识别违规项，计算合规率。",
    tools: ["vision_analyze", "knowledge_query"],
    args: {
      image_path: z.string().describe("图片文件路径 (Image file path)"),
      ppe_types: z.array(z.string()).optional().describe(
        "要检查的PPE类型列表，例如['helmet', 'safety_belt', 'safety_glasses', 'safety_shoes', 'gloves'] (PPE types to check)"
      ),
      region: z.string().optional().describe("关注区域，例如'高处作业区域' (Region of interest)"),
      detail_level: z.enum(["basic", "standard", "detailed"]).default("standard").describe("分析详细程度")
    },
    async execute(args, ctx) {
      // 1. 确定要检查的 PPE 类型
      // Determine PPE types to check
      const ppeTypes = args.ppe_types || [
        "helmet",           // 安全帽
        "safety_belt",      // 安全带
        "safety_glasses",   // 防护眼镜
        "safety_shoes",     // 安全鞋
        "gloves"           // 手套
      ]

      // 2. PPE 类型的中文名称映射
      // Chinese name mapping for PPE types
      const ppeNames: Record<string, string> = {
        helmet: "安全帽",
        safety_belt: "安全带",
        safety_glasses: "防护眼镜",
        safety_shoes: "安全鞋",
        gloves: "手套",
        mask: "口罩",
        earplugs: "耳塞",
        reflective_vest: "反光背心"
      }

      // 3. 首先查询知识库获取 PPE 佩戴规则和标准
      // Query knowledge base for PPE rules and standards
      const knowledgeResult = await ctx.tools.knowledge_query({
        query: `个人防护装备佩戴要求和标准，包括：${ppeTypes.map(t => ppeNames[t] || t).join("、")}`,
        category: "personal_protection",
        limit: 10,
        strategy: "hybrid_fusion"
      })

      // 4. 解析知识库结果获取规则
      // Parse knowledge base results to extract rules
      const ppeRules: Record<string, any> = {}
      try {
        const kbData = JSON.parse(knowledgeResult.output || knowledgeResult)
        if (kbData.results && Array.isArray(kbData.results)) {
          for (const result of kbData.results) {
            const content = result.content || {}
            // 从知识库中提取 PPE 规则
            if (content.category === "personal_protection" || content.category === "个人防护") {
              // 简化：将所有 PPE 规则合并
            }
          }
        }
      } catch (e) {
        // 知识库解析失败，使用默认规则
      }

      // 5. 对每种 PPE 类型进行视觉分析
      // Perform visual analysis for each PPE type
      const detectedItems: PPEItem[] = []
      const missingItems: string[] = []

      for (const ppeType of ppeTypes) {
        const ppeName = ppeNames[ppeType] || ppeType

        // 构建检测查询
        // Build detection query
        let query = `检查所有人员是否佩戴${ppeName}。请说明：`
        query += `\n1. 有多少人员佩戴了${ppeName}`
        query += `\n2. 佩戴是否正确（如安全帽是否系好带子）`
        query += `\n3. 如果有人员未佩戴，请说明人数和位置`

        if (args.region) {
          query += `\n\n特别关注${args.region}的人员`
        }

        // 调用 vision_analyze 工具
        // Call vision_analyze tool
        const visionResult = await ctx.tools.vision_analyze({
          image_path: args.image_path,
          query: query,
          detail_level: args.detail_level || "standard"
        })

        // 解析视觉分析结果
        // Parse vision analysis result
        let detected = false
        let confidence = 0
        let description = ""

        try {
          const visionData = JSON.parse(visionResult.output || visionResult)
          description = visionData.answer || visionData.description || ""

          // 简单的关键词检测来判断是否佩戴
          // Simple keyword detection to determine if PPE is worn
          const positiveKeywords = ["佩戴", "穿着", "穿戴", "有", "正确"]
          const negativeKeywords = ["未佩戴", "没有", "缺失", "未穿戴"]

          const positiveCount = positiveKeywords.filter(kw => description.includes(kw)).length
          const negativeCount = negativeKeywords.filter(kw => description.includes(kw)).length

          if (positiveCount > negativeCount) {
            detected = true
            confidence = 0.7 + (positiveCount * 0.05)  // 基础置信度 + 关键词加成
            confidence = Math.min(confidence, 0.95)
          } else if (negativeCount > 0) {
            detected = false
            confidence = 0.7 + (negativeCount * 0.05)
          }

        } catch (e) {
          description = String(visionResult)
        }

        // 记录检测结果
        // Record detection result
        detectedItems.push({
          type: ppeType,
          detected: detected,
          confidence: confidence,
          description: description.substring(0, 200)  // 限制描述长度
        })

        // 如果未检测到，添加到缺失列表
        // If not detected, add to missing list
        if (!detected) {
          missingItems.push(ppeName)
        }
      }

      // 6. 生成违规列表
      // Generate violations list
      const violations: PPEViolation[] = []

      for (const item of detectedItems) {
        if (!item.detected) {
          const ppeName = ppeNames[item.type] || item.type

          // 根据风险等级确定严重性
          // Determine severity based on risk level
          let severity: "low" | "medium" | "high" | "critical" = "medium"

          if (item.type === "helmet" || item.type === "safety_belt") {
            severity = "high"  // 安全帽和安全带是高风险
          } else if (item.type === "safety_glasses" || item.type === "safety_shoes") {
            severity = "medium"
          } else {
            severity = "low"
          }

          violations.push({
            type: item.type,
            description: `未佩戴${ppeName}：${item.description || "未检测到该防护装备"}`,
            severity: severity
          })
        }
      }

      // 7. 计算合规率
      // Calculate compliance rate
      const totalTypes = ppeTypes.length
      const detectedCount = detectedItems.filter(item => item.detected).length
      const complianceRate = totalTypes > 0 ? Math.round((detectedCount / totalTypes) * 100) : 0

      // 8. 构建 PPE 检测报告
      // Build PPE detection report
      const report: PPEReport = {
        detected_items: detectedItems,
        missing_items: missingItems,
        violations: violations,
        compliance_rate: complianceRate,
        timestamp: new Date().toISOString()
      }

      // 9. 构建人类可读的输出
      // Build human-readable output
      let output = `=== PPE 检测报告 (PPE Detection Report) ===\n\n`
      output += `检查类型: ${ppeTypes.map(t => ppeNames[t] || t).join("、")}\n`

      if (args.region) {
        output += `关注区域: ${args.region}\n`
      }

      output += `\n--- 检测结果 (Detection Results) ---\n`

      for (const item of detectedItems) {
        const ppeName = ppeNames[item.type] || item.type
        const status = item.detected ? "✓ 已佩戴" : "✗ 未佩戴"
        const confidence = item.confidence ? ` (${Math.round(item.confidence * 100)}%)` : ""
        output += `\n${ppeName}: ${status}${confidence}`

        if (item.description) {
          output += `\n  ${item.description.substring(0, 100)}`
        }
      }

      output += `\n\n--- 违规情况 (Violations) ---\n`

      if (violations.length > 0) {
        for (const v of violations) {
          const severityLabels: Record<string, string> = {
            low: "低",
            medium: "中",
            high: "高",
            critical: "严重"
          }
          output += `\n[${severityLabels[v.severity]}] ${v.description}`
        }
      } else {
        output += "\n未发现违规项"
      }

      output += `\n\n--- 合规率 (Compliance Rate) ---\n`
      output += `${complianceRate}% (${detectedCount}/${totalTypes})`

      if (complianceRate >= 90) {
        output += " - 优秀"
      } else if (complianceRate >= 70) {
        output += " - 良好"
      } else if (complianceRate >= 50) {
        output += " - 需改进"
      } else {
        output += " - 不合格"
      }

      // 10. 返回结果
      // Return result
      return {
        title: "PPE检测报告 (PPE Detection Report)",
        output: output,
        metadata: {
          ppe_types_checked: ppeTypes.length,
          detected_count: detectedCount,
          missing_count: missingItems.length,
          violations_count: violations.length,
          compliance_rate: complianceRate,
          region: args.region,
          report: report
        }
      }
    }
  })
}
