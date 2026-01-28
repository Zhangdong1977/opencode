import { Skill } from "@opencode-ai/plugin"
import { z } from "zod"

/**
 * 风险评估技能
 * Risk Assessment Skill
 *
 * 综合评估场景的安全风险，聚合多个检测技能的结果。
 * Comprehensive safety risk assessment, aggregating results from multiple detection skills.
 *
 * Implements requirement 2.5: Comprehensive risk assessment.
 */

/**
 * 风险点
 */
interface RiskPoint {
  /** 风险ID */
  id: string
  /** 风险类型 */
  type: string
  /** 描述 */
  description: string
  /** 风险等级 */
  severity: "low" | "medium" | "high" | "critical"
  /** 来源（哪个技能检测到） */
  source: string
  /** 位置 */
  location?: string
}

/**
 * 整改建议
 */
interface Recommendation {
  /** 建议ID */
  id: string
  /** 优先级 */
  priority: "urgent" | "high" | "medium" | "low"
  /** 描述 */
  description: string
  /** 相关风险点IDs */
  related_risk_ids: string[]
}

/**
 * 优先行动项
 */
interface PriorityAction {
  /** 行动ID */
  id: string
  /** 优先级 */
  priority: "urgent" | "high" | "medium"
  /** 描述 */
  description: string
  /** 截止时间（天数） */
  deadline_days: number
  /** 负责人建议 */
  responsible_party?: string
}

/**
 * 风险评估报告
 */
interface RiskAssessment {
  /** 所有风险点 */
  risk_points: RiskPoint[]
  /** 总体风险等级 */
  overall_risk_level: "low" | "medium" | "high" | "critical"
  /** 风险评分 (0-100, 越高越危险) */
  risk_score: number
  /** 整改建议列表 */
  recommendations: Recommendation[]
  /** 优先行动项 */
  priority_actions: PriorityAction[]
  /** 检测时间戳 */
  timestamp: string
}

export default {
  risk_assessment: Skill.define("risk_assessment", {
    description: "综合评估场景安全风险，聚合 PPE 检测、消防安全、设备安全等多个维度的检测结果，计算总体风险等级，生成优先整改建议和行动计划。",
    tools: ["vision_analyze", "knowledge_query"],
    args: {
      image_path: z.string().describe("图片文件路径 (Image file path)"),
      assessment_scope: z.array(z.string()).optional().describe(
        "评估范围，例如['ppe', 'fire_safety', 'equipment'] (Assessment scope)"
      ),
      include_recommendations: z.boolean().default(true).describe("是否包含整改建议"),
      detail_level: z.enum(["basic", "standard", "detailed"]).default("standard").describe("分析详细程度")
    },
    async execute(args, ctx) {
      // 1. 确定评估范围
      // Determine assessment scope
      const scope = args.assessment_scope || ["ppe", "fire_safety", "equipment"]

      // 2. 初始化风险点列表
      // Initialize risk points list
      const riskPoints: RiskPoint[] = []

      // 3. 综合场景分析（使用 vision_analyze）
      // Comprehensive scene analysis
      const sceneQuery = `请全面分析这个场景的安全状况：
1. 人员数量和位置
2. 进行的活动类型
3. 使用的设备和工具
4. 环境特点（室内/室外、高处、密闭空间等）
5. 可见的安全隐患

请详细列出所有观察到的安全相关信息。`

      const sceneResult = await ctx.tools.vision_analyze({
        image_path: args.image_path,
        query: sceneQuery,
        detail_level: args.detail_level || "standard"
      })

      // 解析场景分析结果
      // Parse scene analysis result
      let sceneDescription = ""
      try {
        const sceneData = JSON.parse(sceneResult.output || sceneResult)
        sceneDescription = sceneData.answer || sceneData.description || ""
      } catch (e) {
        sceneDescription = String(sceneResult)
      }

      // 4. PPE 风险评估
      // PPE risk assessment
      if (scope.includes("ppe")) {
        const ppeQuery = `检查人员的个人防护装备佩戴情况：
1. 是否佩戴安全帽
2. 高处作业是否系安全带
3. 是否佩戴防护眼镜
4. 是否穿着安全鞋
5. 是否佩戴手套

请说明每个人员的PPE佩戴状况。`

        const ppeResult = await ctx.tools.vision_analyze({
          image_path: args.image_path,
          query: ppeQuery,
          detail_level: args.detail_level || "standard"
        })

        // 解析 PPE 结果
        // Parse PPE results
        try {
          const ppeData = JSON.parse(ppeResult.output || ppeResult)
          const ppeDesc = ppeData.answer || ppeData.description || ""

          // 检查 PPE 缺失
          // Check for missing PPE
          const ppeItems = [
            { name: "安全帽", keyword: "安全帽", severity: "high" as const },
            { name: "安全带", keyword: "安全带", severity: "critical" as const },
            { name: "防护眼镜", keyword: "防护眼镜", severity: "medium" as const },
            { name: "安全鞋", keyword: "安全鞋", severity: "medium" as const },
            { name: "手套", keyword: "手套", severity: "low" as const }
          ]

          for (const item of ppeItems) {
            // 检查是否提到未佩戴
            // Check if not wearing is mentioned
            if (ppeDesc.includes(`未佩戴${item.keyword}`) ||
                ppeDesc.includes(`没有${item.keyword}`) ||
                (ppeDesc.includes("未佩戴") && !ppeDesc.includes(item.keyword))) {

              riskPoints.push({
                id: `ppe_${item.keyword}`,
                type: "ppe",
                description: `未佩戴${item.name}`,
                severity: item.severity,
                source: "ppe_detection"
              })
            }
          }

        } catch (e) {
          // PPE 解析失败
        }
      }

      // 5. 消防安全风险评估
      // Fire safety risk assessment
      if (scope.includes("fire_safety")) {
        const fireQuery = `检查消防安全状况：
1. 是否有易燃物品存放
2. 是否有明火作业
3. 是否看到灭火器
4. 紧急出口是否畅通
5. 电气线路是否安全

请详细描述每个方面的情况。`

        const fireResult = await ctx.tools.vision_analyze({
          image_path: args.image_path,
          query: fireQuery,
          detail_level: args.detail_level || "standard"
        })

        // 解析消防安全结果
        // Parse fire safety results
        try {
          const fireData = JSON.parse(fireResult.output || fireResult)
          const fireDesc = fireData.answer || fireData.description || ""

          // 检查消防隐患
          // Check fire hazards
          const fireHazards = [
            { keyword: "易燃", severity: "high" as const, desc: "存放易燃物品" },
            { keyword: "明火", severity: "high" as const, desc: "存在明火作业" },
            { keyword: "未配备灭火器", severity: "medium" as const, desc: "未配备灭火器" },
            { keyword: "阻挡", severity: "high" as const, desc: "出口通道被阻挡" },
            { keyword: "线路", severity: "medium" as const, desc: "电气线路隐患" }
          ]

          for (const hazard of fireHazards) {
            if (fireDesc.includes(hazard.keyword)) {
              riskPoints.push({
                id: `fire_${hazard.keyword}`,
                type: "fire_safety",
                description: hazard.desc,
                severity: hazard.severity,
                source: "fire_safety_detection"
              })
            }
          }

        } catch (e) {
          // 消防解析失败
        }
      }

      // 6. 设备安全风险评估
      // Equipment safety risk assessment
      if (scope.includes("equipment")) {
        const equipQuery = `检查设备安全使用情况：
1. 设备是否完好
2. 是否按规程操作
3. 是否有安全防护措施
4. 是否存在违规操作
5. 设备周围是否安全

请详细说明发现的设备安全问题。`

        const equipResult = await ctx.tools.vision_analyze({
          image_path: args.image_path,
          query: equipQuery,
          detail_level: args.detail_level || "standard"
        })

        // 解析设备安全结果
        // Parse equipment safety results
        try {
          const equipData = JSON.parse(equipResult.output || equipResult)
          const equipDesc = equipData.answer || equipData.description || ""

          // 检查设备违规
          // Check equipment violations
          const equipViolations = [
            { keyword: "违规", severity: "high" as const, desc: "设备违规操作" },
            { keyword: "破损", severity: "high" as const, desc: "设备损坏" },
            { keyword: "缺少防护", severity: "medium" as const, desc: "缺少安全防护" },
            { keyword: "超载", severity: "critical" as const, desc: "设备超载" }
          ]

          for (const violation of equipViolations) {
            if (equipDesc.includes(violation.keyword)) {
              riskPoints.push({
                id: `equip_${violation.keyword}`,
                type: "equipment",
                description: violation.desc,
                severity: violation.severity,
                source: "equipment_safety_detection"
              })
            }
          }

        } catch (e) {
          // 设备解析失败
        }
      }

      // 7. 如果没有检测到任何风险点，添加通用评估
      // Add generic assessment if no risks detected
      if (riskPoints.length === 0) {
        riskPoints.push({
          id: "general_inspection",
          type: "general",
          description: "建议进行现场人工检查，确认潜在的安全隐患",
          severity: "low",
          source: "risk_assessment"
        })
      }

      // 8. 计算总体风险等级和评分
      // Calculate overall risk level and score
      let riskScore = 0

      for (const point of riskPoints) {
        switch (point.severity) {
          case "critical": riskScore += 25; break
          case "high": riskScore += 15; break
          case "medium": riskScore += 8; break
          case "low": riskScore += 3; break
        }
      }

      // 风险评分上限为 100
      // Cap risk score at 100
      riskScore = Math.min(riskScore, 100)

      // 确定总体风险等级
      // Determine overall risk level
      let overallRiskLevel: "low" | "medium" | "high" | "critical" = "low"
      if (riskScore >= 70) {
        overallRiskLevel = "critical"
      } else if (riskScore >= 50) {
        overallRiskLevel = "high"
      } else if (riskScore >= 25) {
        overallRiskLevel = "medium"
      } else {
        overallRiskLevel = "low"
      }

      // 9. 生成整改建议
      // Generate recommendations
      const recommendations: Recommendation[] = []
      const priorityActions: PriorityAction[] = []

      if (args.include_recommendations !== false) {
        // 为严重和高级风险生成建议
        // Generate recommendations for critical and high risks
        const criticalRisks = riskPoints.filter(r => r.severity === "critical")
        const highRisks = riskPoints.filter(r => r.severity === "high")

        // 严重风险优先行动
        // Priority actions for critical risks
        for (const risk of criticalRisks) {
          const action: PriorityAction = {
            id: `action_${risk.id}`,
            priority: "urgent",
            description: `立即整改：${risk.description}`,
            deadline_days: 1,
            responsible_party: "现场负责人"
          }
          priorityActions.push(action)

          recommendations.push({
            id: `rec_${risk.id}`,
            priority: "urgent",
            description: `${risk.description}属于严重安全隐患，必须立即整改。建议：\n1. 停止相关作业\n2. 采取临时防护措施\n3. 制定整改方案\n4. 整改验收后方可恢复作业`,
            related_risk_ids: [risk.id]
          })
        }

        // 高风险优先行动
        // Priority actions for high risks
        for (const risk of highRisks) {
          const action: PriorityAction = {
            id: `action_${risk.id}`,
            priority: "high",
            description: `尽快整改：${risk.description}`,
            deadline_days: 3,
            responsible_party: "安全员"
          }
          priorityActions.push(action)

          recommendations.push({
            id: `rec_${risk.id}`,
            priority: "high",
            description: `${risk.description}属于高风险项，建议尽快整改并制定预防措施。`,
            related_risk_ids: [risk.id]
          })
        }

        // 中风险建议
        // Medium risk recommendations
        const mediumRisks = riskPoints.filter(r => r.severity === "medium")
        if (mediumRisks.length > 0) {
          recommendations.push({
            id: "rec_medium_combined",
            priority: "medium",
            description: `存在${mediumRisks.length}项中等风险：${mediumRisks.map(r => r.description).join("、")}。建议在日常安全检查中关注并逐步改善。`,
            related_risk_ids: mediumRisks.map(r => r.id)
          })
        }

        // 低风险建议
        // Low risk recommendations
        const lowRisks = riskPoints.filter(r => r.severity === "low")
        if (lowRisks.length > 0) {
          recommendations.push({
            id: "rec_low_combined",
            priority: "low",
            description: `存在${lowRisks.length}项低风险：${lowRisks.map(r => r.description).join("、")}。建议持续关注，防止升级。`,
            related_risk_ids: lowRisks.map(r => r.id)
          })
        }
      }

      // 10. 构建风险评估报告
      // Build risk assessment report
      const report: RiskAssessment = {
        risk_points: riskPoints,
        overall_risk_level: overallRiskLevel,
        risk_score: riskScore,
        recommendations: recommendations,
        priority_actions: priorityActions,
        timestamp: new Date().toISOString()
      }

      // 11. 构建人类可读的输出
      // Build human-readable output
      let output = `=== 安全风险评估报告 (Safety Risk Assessment) ===\n\n`

      output += `--- 总体风险等级 (Overall Risk Level) ---\n`
      const levelLabels: Record<string, string> = {
        low: "低风险 (Low)",
        medium: "中等风险 (Medium)",
        high: "高风险 (High)",
        critical: "严重风险 (Critical)"
      }
      output += `${levelLabels[overallRiskLevel]} - 风险评分: ${riskScore}/100\n`

      output += `\n--- 风险点列表 (Risk Points) ---\n`

      // 按严重程度分组
      // Group by severity
      const groupedRisks = {
        critical: riskPoints.filter(r => r.severity === "critical"),
        high: riskPoints.filter(r => r.severity === "high"),
        medium: riskPoints.filter(r => r.severity === "medium"),
        low: riskPoints.filter(r => r.severity === "low")
      }

      for (const [severity, risks] of Object.entries(groupedRisks)) {
        if (risks.length > 0) {
          const severityLabels: Record<string, string> = {
            critical: "严重",
            high: "高",
            medium: "中",
            low: "低"
          }
          output += `\n【${severityLabels[severity]}风险】(${risks.length}项)\n`

          for (const risk of risks) {
            output += `\n  • ${risk.description}`
            output += ` [来源: ${risk.source}]`
          }
        }
      }

      if (priorityActions.length > 0) {
        output += `\n\n--- 优先行动项 (Priority Actions) ---\n`
        for (const action of priorityActions) {
          const priorityLabels: Record<string, string> = {
            urgent: "紧急",
            high: "高",
            medium: "中",
            low: "低"
          }
          output += `\n[${priorityLabels[action.priority]}] ${action.description}`
          output += `\n  截止时间: ${action.deadline_days}天内`
          if (action.responsible_party) {
            output += `\n  负责人: ${action.responsible_party}`
          }
        }
      }

      if (recommendations.length > 0) {
        output += `\n\n--- 整改建议 (Recommendations) ---\n`
        for (const rec of recommendations) {
          const priorityLabels: Record<string, string> = {
            urgent: "紧急",
            high: "高",
            medium: "中",
            low: "低"
          }
          output += `\n[${priorityLabels[rec.priority]}] ${rec.description}\n`
        }
      }

      // 12. 返回结果
      // Return result
      return {
        title: "安全风险评估报告 (Safety Risk Assessment)",
        output: output,
        metadata: {
          assessment_scope: scope,
          total_risk_points: riskPoints.length,
          critical_risks: groupedRisks.critical.length,
          high_risks: groupedRisks.high.length,
          medium_risks: groupedRisks.medium.length,
          low_risks: groupedRisks.low.length,
          overall_risk_level: overallRiskLevel,
          risk_score: riskScore,
          priority_actions_count: priorityActions.length,
          report: report
        }
      }
    }
  })
}
