import { Skill } from "@opencode-ai/plugin"
import { z } from "zod"

/**
 * 设备安全检测技能
 * Equipment Safety Detection Skill
 *
 * 专门用于检测和分析设备安全使用情况。
 * Specialized skill for detecting and analyzing equipment safety usage.
 *
 * Implements requirement 2.4: Equipment safety usage detection.
 */

/**
 * 设备违规项
 */
interface EquipmentViolation {
  /** 设备类型 */
  equipment_type: string
  /** 违规描述 */
  description: string
  /** 风险等级 */
  severity: "low" | "medium" | "high" | "critical"
  /** 位置 */
  location?: string
}

/**
 * 不安全操作
 */
interface UnsafeOperation {
  /** 操作类型 */
  operation_type: string
  /** 描述 */
  description: string
  /** 风险等级 */
  severity: "low" | "medium" | "high" | "critical"
}

/**
 * 设备安全报告
 */
interface EquipmentSafetyReport {
  /** 设备违规列表 */
  equipment_violations: EquipmentViolation[]
  /** 不安全操作列表 */
  unsafe_operations: UnsafeOperation[]
  /** 设备总数 */
  total_equipment?: number
  /** 安全评分 (0-100) */
  safety_score: number
  /** 时间戳 */
  timestamp: string
}

export default {
  equipment_safety: Skill.define("equipment_safety", {
    description: "检测和分析设备安全使用情况，包括设备状态、操作规范性、防护措施等。识别设备违规操作、未按规程使用设备、缺少安全防护等不安全行为。",
    tools: ["vision_analyze", "knowledge_query"],
    args: {
      image_path: z.string().describe("图片文件路径 (Image file path)"),
      equipment_types: z.array(z.string()).optional().describe(
        "关注的设备类型，例如['scaffolding', 'electrical', 'machinery', 'vehicle'] (Equipment types)"
      ),
      detail_level: z.enum(["basic", "standard", "detailed"]).default("standard").describe("分析详细程度")
    },
    async execute(args, ctx) {
      // 1. 确定要检查的设备类型
      // Determine equipment types to check
      const equipmentTypes = args.equipment_types || [
        "scaffolding",      // 脚手架
        "electrical",        // 电气设备
        "machinery",        // 机械
        "vehicle",          // 车辆
        "lifting",          // 起重设备
        "welding"           // 焊接设备
      ]

      // 2. 设备类型的中文名称映射
      // Chinese name mapping for equipment types
      const equipmentNames: Record<string, string> = {
        scaffolding: "脚手架",
        electrical: "电气设备",
        machinery: "机械设备",
        vehicle: "车辆",
        lifting: "起重设备",
        welding: "焊接设备",
        excavator: "挖掘机",
        crane: "起重机",
        forklift: "叉车",
        ladder: "梯子"
      }

      // 3. 查询知识库获取设备安全规则
      // Query knowledge base for equipment safety rules
      const equipmentList = equipmentTypes.map(t => equipmentNames[t] || t).join("、")
      const knowledgeResult = await ctx.tools.knowledge_query({
        query: `设备安全使用规范和检查要点，包括：${equipmentList}`,
        category: "equipment",
        limit: 10,
        strategy: "hybrid_fusion"
      })

      // 4. 初始化报告数据
      // Initialize report data
      const equipmentViolations: EquipmentViolation[] = []
      const unsafeOperations: UnsafeOperation[] = []

      // 5. 检测各种设备的违规情况
      // Detect violations for various equipment types
      for (const equipType of equipmentTypes) {
        const equipName = equipmentNames[equipType] || equipType

        // 构建设备检查查询
        // Build equipment inspection query
        let query = `请检查场景中的${equipName}的安全使用情况：\n`

        // 根据设备类型添加特定检查项
        // Add specific check items based on equipment type
        switch (equipType) {
          case "scaffolding":
            query += `1. 脚手架是否稳固，有无倾斜
2. 脚手板是否铺设完整
3. 是否有安全护栏和挡脚板
4. 作业人员是否系安全带
5. 脚手架上是否有超载堆放`
            break
          case "electrical":
            query += `1. 电气设备是否有接地保护
2. 电线电缆是否完好无损
3. 是否有漏电保护器
4. 配电箱是否上锁
5. 是否存在私拉乱接电线`
            break
          case "machinery":
            query += `1. 设备防护装置是否完好
2. 操作人员是否经过培训
3. 是否按规程操作
4. 设备是否在有效期内
5. 是否有安全警示标志`
            break
          case "vehicle":
            query += `1. 车辆是否按规定停放
2. 是否有专人指挥
3. 作业区域是否设置警戒
4. 车辆是否年检合格
5. 驾驶员是否持证上岗`
            break
          case "lifting":
            query += `1. 起重设备是否检验合格
2. 吊装区域是否警戒
3. 是否有信号指挥员
4. 吊物下是否站人
5. 钢丝绳是否符合标准`
            break
          case "welding":
            query += `1. 焊接作业是否办理动火证
2. 附近是否有易燃物品
3. 是否配备灭火器
4. 作业人员是否佩戴防护用品
5. 是否有监护人`
            break
          default:
            query += `1. 设备是否完好
2. 是否按规程操作
3. 是否采取安全防护措施
4. 作业环境是否安全`
        }

        // 调用 vision_analyze 工具
        // Call vision_analyze tool
        const visionResult = await ctx.tools.vision_analyze({
          image_path: args.image_path,
          query: query,
          detail_level: args.detail_level || "standard"
        })

        // 解析检测结果
        // Parse detection results
        try {
          const visionData = JSON.parse(visionResult.output || visionResult)
          const description = visionData.answer || visionData.description || ""

          // 定义违规关键词模式
          // Define violation keyword patterns
          const violationPatterns = [
            // 通用违规
            { keyword: "未佩戴", severity: "high" as const, violation: "未佩戴防护用品" },
            { keyword: "没有", severity: "medium" as const, violation: "缺少安全设施" },
            { keyword: "违规", severity: "high" as const, violation: "违规操作" },
            { keyword: "超载", severity: "critical" as const, violation: "超载使用" },
            { keyword: "破损", severity: "high" as const, violation: "设备损坏" },

            // 脚手架相关
            { keyword: "倾斜", severity: "critical" as const, violation: "脚手架倾斜不稳定" },
            { keyword: "缺护栏", severity: "high" as const, violation: "缺少安全护栏" },

            // 电气相关
            { keyword: "漏电", severity: "critical" as const, violation: "漏电隐患" },
            { keyword: "乱接", severity: "high" as const, violation: "私拉乱接电线" },
            { keyword: "未接地", severity: "high" as const, violation: "未接地保护" },

            // 车辆/起重相关
            { keyword: "未警戒", severity: "medium" as const, violation: "未设置警戒区域" },
            { keyword: "站人", severity: "critical" as const, violation: "吊物下站人" },

            // 焊接相关
            { keyword: "易燃", severity: "high" as const, violation: "附近有易燃物品" },
            { keyword: "未办证", severity: "medium" as const, violation: "未办理动火证" }
          ]

          // 检查违规项
          // Check for violations
          for (const { keyword, severity, violation } of violationPatterns) {
            if (description.includes(keyword)) {
              // 检查是否已添加类似违规
              const isDuplicate = equipmentViolations.some(
                v => v.equipment_type === equipType && v.description.includes(violation)
              )

              if (!isDuplicate) {
                equipmentViolations.push({
                  equipment_type: equipType,
                  description: `${equipName}${violation}`,
                  severity: severity,
                  location: "场景中"
                })
              }
            }
          }

          // 检查不安全操作
          // Check for unsafe operations
          const unsafeOperationPatterns = [
            { keyword: "未系安全带", operation: "高处作业未系安全带", severity: "critical" as const },
            { keyword: "未戴安全帽", operation: "未佩戴安全帽", severity: "high" as const },
            { keyword: "无证", operation: "无证操作", severity: "high" as const },
            { keyword: "违章作业", operation: "违章作业", severity: "high" as const },
            { keyword: "无人指挥", operation: "作业无专人指挥", severity: "medium" as const }
          ]

          for (const { keyword, operation, severity } of unsafeOperationPatterns) {
            if (description.includes(keyword)) {
              const isDuplicate = unsafeOperations.some(
                o => o.operation_type === operation
              )

              if (!isDuplicate) {
                unsafeOperations.push({
                  operation_type: operation,
                  description: `${equipName}作业中${operation}`,
                  severity: severity
                })
              }
            }
          }

        } catch (e) {
          // 解析失败，添加通用检查结果
          // Parse failed, add generic check result
          equipmentViolations.push({
            equipment_type: equipType,
            description: `${equipName}需要人工检查确认安全状况`,
            severity: "low"
          })
        }
      }

      // 6. 计算设备安全评分
      // Calculate equipment safety score
      let scoreDeduction = 0

      // 设备违规扣分
      // Deduct points for equipment violations
      for (const violation of equipmentViolations) {
        switch (violation.severity) {
          case "critical": scoreDeduction += 25; break
          case "high": scoreDeduction += 15; break
          case "medium": scoreDeduction += 8; break
          case "low": scoreDeduction += 3; break
        }
      }

      // 不安全操作扣分
      // Deduct points for unsafe operations
      for (const operation of unsafeOperations) {
        switch (operation.severity) {
          case "critical": scoreDeduction += 20; break
          case "high": scoreDeduction += 12; break
          case "medium": scoreDeduction += 6; break
          case "low": scoreDeduction += 2; break
        }
      }

      const safetyScore = Math.max(0, Math.min(100, 100 - scoreDeduction))

      // 7. 构建设备安全报告
      // Build equipment safety report
      const report: EquipmentSafetyReport = {
        equipment_violations: equipmentViolations,
        unsafe_operations: unsafeOperations,
        total_equipment: equipmentTypes.length,
        safety_score: safetyScore,
        timestamp: new Date().toISOString()
      }

      // 8. 构建人类可读的输出
      // Build human-readable output
      let output = `=== 设备安全检测报告 (Equipment Safety Report) ===\n\n`
      output += `检查设备类型: ${equipmentTypes.map(t => equipmentNames[t] || t).join("、")}\n`

      output += `\n--- 设备违规情况 (Equipment Violations) ---\n`
      if (equipmentViolations.length > 0) {
        for (const violation of equipmentViolations) {
          const severityLabels: Record<string, string> = {
            low: "低",
            medium: "中",
            high: "高",
            critical: "严重"
          }
          const equipName = equipmentNames[violation.equipment_type] || violation.equipment_type
          output += `\n[${severityLabels[violation.severity]}] ${equipName}: ${violation.description}`
          if (violation.location) {
            output += ` (${violation.location})`
          }
        }
      } else {
        output += "\n未检测到明显设备违规"
      }

      output += `\n\n--- 不安全操作 (Unsafe Operations) ---\n`
      if (unsafeOperations.length > 0) {
        for (const operation of unsafeOperations) {
          const severityLabels: Record<string, string> = {
            low: "低",
            medium: "中",
            high: "高",
            critical: "严重"
          }
          output += `\n[${severityLabels[operation.severity]}] ${operation.description}`
        }
      } else {
        output += "\n未检测到明显不安全操作"
      }

      output += `\n\n--- 设备安全评分 (Equipment Safety Score) ---\n`
      output += `${safetyScore}/100`

      if (safetyScore >= 90) {
        output += " - 优秀"
      } else if (safetyScore >= 70) {
        output += " - 良好"
      } else if (safetyScore >= 50) {
        output += " - 需改进"
      } else {
        output += " - 不合格"
      }

      // 9. 返回结果
      // Return result
      return {
        title: "设备安全检测报告 (Equipment Safety Report)",
        output: output,
        metadata: {
          equipment_types_checked: equipmentTypes.length,
          violations_count: equipmentViolations.length,
          unsafe_operations_count: unsafeOperations.length,
          safety_score: safetyScore,
          report: report
        }
      }
    }
  })
}
