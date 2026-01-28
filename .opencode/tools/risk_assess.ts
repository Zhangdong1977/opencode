import { tool } from "@opencode-ai/plugin"

/**
 * 风险评估工具
 * 结合场景信息和安全规范进行风险评估
 */
export default tool({
  description: "基于场景信息和安全规范进行综合风险评估，输出风险等级和建议措施",
  args: {
    scene_context: tool.schema.string().describe("JSON格式的场景上下文信息"),
    matched_rules: tool.schema.string().describe("JSON格式的匹配安全规范列表"),
    assessment_detail: tool.schema.enum(["summary", "standard", "detailed"]).default("standard")
  },
  async execute(args) {
    const scene = JSON.parse(args.scene_context)
    const rules = JSON.parse(args.matched_rules)

    const response = await fetch('http://localhost:8000/api/v1/assessment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scene: scene,
        rules: rules,
        detail_level: args.assessment_detail
      })
    })

    const assessment = await response.json()

    let output = `=== 安全风险评估报告 ===\n\n`
    output += `总体风险等级: ${assessment.risk_level.toUpperCase()}\n`
    output += `置信度: ${(assessment.confidence * 100).toFixed(1)}%\n\n`

    if (assessment.risk_points && assessment.risk_points.length > 0) {
      output += `识别的风险点 (${assessment.risk_points.length}个):\n`
      assessment.risk_points.forEach((rp: any, i: number) => {
        output += `\n${i + 1}. ${rp.rule_title}\n`
        output += `   违规情况: ${rp.violation}\n`
        output += `   证据: ${rp.evidence}\n`
        output += `   严重程度: ${rp.severity}\n`
      })
    }

    if (assessment.recommendations && assessment.recommendations.length > 0) {
      output += `\n建议措施:\n`
      assessment.recommendations.forEach((rec: string, i: number) => {
        output += `${i + 1}. ${rec}\n`
      })
    }

    return output
  }
})
