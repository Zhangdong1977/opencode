import { Skill } from "@opencode-ai/plugin"
import { z } from "zod"

/**
 * 消防安全检测技能
 * Fire Safety Detection Skill
 *
 * 专门用于检测和分析消防安全相关的隐患。
 * Specialized skill for detecting and analyzing fire safety hazards.
 *
 * Implements requirement 2.3: Fire safety hazard detection.
 */

/**
 * 火灾隐患项
 */
interface FireHazard {
  /** 隐患类型 */
  type: string
  /** 描述 */
  description: string
  /** 风险等级 */
  severity: "low" | "medium" | "high" | "critical"
  /** 位置 */
  location?: string
}

/**
 * 消防设备状态
 */
interface EquipmentStatus {
  /** 设备类型 */
  type: string
  /** 状态 */
  status: "present" | "missing" | "blocked" | "expired"
  /** 描述 */
  description?: string
}

/**
 * 消防安全报告
 */
interface FireSafetyReport {
  /** 火灾隐患列表 */
  fire_hazards: FireHazard[]
  /** 消防设备状态 */
  equipment_status: EquipmentStatus[]
  /** 紧急出口状态 */
  emergency_exits: {
    /** 出口数量 */
    count: number
    /** 是否畅通 */
    clear: boolean
    /** 描述 */
    description?: string
  }
  /** 总体评分 (0-100) */
  safety_score: number
  /** 时间戳 */
  timestamp: string
}

export default {
  fire_safety: Skill.define("fire_safety", {
    description: "检测和分析消防安全隐患，包括易燃物品存放、消防设备状态、紧急出口畅通情况等。识别火灾风险点，评估消防安全等级，提供整改建议。",
    tools: ["vision_analyze", "knowledge_query"],
    args: {
      image_path: z.string().describe("图片文件路径 (Image file path)"),
      check_types: z.array(z.string()).optional().describe(
        "检查类型列表，例如['fire_hazards', 'equipment', 'exits'] (Check types)"
      ),
      detail_level: z.enum(["basic", "standard", "detailed"]).default("standard").describe("分析详细程度")
    },
    async execute(args, ctx) {
      // 1. 确定要检查的类型
      // Determine check types
      const checkTypes = args.check_types || ["fire_hazards", "equipment", "exits"]

      // 2. 首先查询知识库获取消防安全规则
      // Query knowledge base for fire safety rules
      const knowledgeResult = await ctx.tools.knowledge_query({
        query: "消防安全检查要点、消防设备配置要求、火灾隐患识别标准",
        category: "fire_safety",
        limit: 10,
        strategy: "hybrid_fusion"
      })

      // 3. 初始化报告数据
      // Initialize report data
      const fireHazards: FireHazard[] = []
      const equipmentStatus: EquipmentStatus[] = []
      let emergencyExits = {
        count: 0,
        clear: false,
        description: ""
      }

      // 4. 检查火灾隐患
      // Check fire hazards
      if (checkTypes.includes("fire_hazards")) {
        const hazardQuery = `请检查场景中的火灾隐患，包括：
1. 易燃物品的存放（如汽油、油漆、木材等）
2. 电气设备和线路的安全状况
3. 明火或高温作业
4. 吸烟行为
5. 其他可能引发火灾的因素

请详细描述发现的每个隐患点及其位置。`

        const hazardResult = await ctx.tools.vision_analyze({
          image_path: args.image_path,
          query: hazardQuery,
          detail_level: args.detail_level || "standard"
        })

        // 解析火灾隐患
        // Parse fire hazards
        try {
          const hazardData = JSON.parse(hazardResult.output || hazardResult)
          const description = hazardData.answer || hazardData.description || ""

          // 基于关键词识别常见火灾隐患
          // Identify common fire hazards based on keywords
          const hazardKeywords = [
            { keyword: "易燃", severity: "high" as const, type: "flammable_materials" },
            { keyword: "汽油", severity: "critical" as const, type: "fuel_storage" },
            { keyword: "电气", severity: "high" as const, type: "electrical" },
            { keyword: "线路", severity: "high" as const, type: "electrical_wiring" },
            { keyword: "明火", severity: "high" as const, type: "open_flame" },
            { keyword: "焊接", severity: "medium" as const, type: "hot_work" },
            { keyword: "吸烟", severity: "medium" as const, type: "smoking" },
            { keyword: "堆放", severity: "medium" as const, type: "improper_storage" }
          ]

          for (const { keyword, severity, type } of hazardKeywords) {
            if (description.includes(keyword)) {
              fireHazards.push({
                type: type,
                description: `检测到${keyword}相关隐患`,
                severity: severity,
                location: "场景中"
              })
            }
          }

          // 如果没有检测到任何隐患，添加一个默认检查结果
          if (fireHazards.length === 0) {
            fireHazards.push({
              type: "general",
              description: "需要现场检查确认是否有易燃物品存放",
              severity: "low"
            })
          }

        } catch (e) {
          fireHazards.push({
            type: "unknown",
            description: "火灾隐患检测失败，需要人工检查",
            severity: "medium"
          })
        }
      }

      // 5. 检查消防设备
      // Check fire safety equipment
      if (checkTypes.includes("equipment")) {
        const equipmentQuery = `请检查场景中的消防设备，包括：
1. 灭火器（数量、位置、是否在有效期内）
2. 消火栓（是否可见、是否被遮挡）
3. 消防报警器
4. 消防标志

请说明每种设备的状况。`

        const equipmentResult = await ctx.tools.vision_analyze({
          image_path: args.image_path,
          query: equipmentQuery,
          detail_level: args.detail_level || "standard"
        })

        // 解析消防设备状态
        // Parse equipment status
        try {
          const equipData = JSON.parse(equipmentResult.output || equipmentResult)
          const description = equipData.answer || equipData.description || ""

          // 检查灭火器
          // Check fire extinguishers
          if (description.includes("灭火器")) {
            if (description.includes("没有") || description.includes("未见") || description.includes("缺失")) {
              equipmentStatus.push({
                type: "fire_extinguisher",
                status: "missing",
                description: "未发现灭火器"
              })
            } else {
              equipmentStatus.push({
                type: "fire_extinguisher",
                status: "present",
                description: "检测到灭火器"
              })
            }
          } else {
            equipmentStatus.push({
              type: "fire_extinguisher",
              status: "missing",
              description: "未明显看到灭火器"
            })
          }

          // 检查消火栓
          // Check fire hydrants
          if (description.includes("消火栓")) {
            if (description.includes("遮挡") || description.includes("阻挡")) {
              equipmentStatus.push({
                type: "fire_hydrant",
                status: "blocked",
                description: "消火栓被遮挡"
              })
            } else {
              equipmentStatus.push({
                type: "fire_hydrant",
                status: "present",
                description: "检测到消火栓"
              })
            }
          }

          // 检查消防标志
          // Check fire safety signs
          if (description.includes("标志") || description.includes("指示")) {
            equipmentStatus.push({
              type: "safety_signs",
              status: "present",
              description: "检测到消防标志"
            })
          }

        } catch (e) {
          equipmentStatus.push({
            type: "unknown",
            status: "missing",
            description: "消防设备检测失败"
          })
        }
      }

      // 6. 检查紧急出口
      // Check emergency exits
      if (checkTypes.includes("exits")) {
        const exitQuery = `请检查场景中的紧急出口和安全通道：
1. 是否能看到紧急出口标志
2. 出口通道是否畅通无阻
3. 是否有物品堆放阻挡通道
4. 出口门是否处于关闭状态（但未上锁）

请详细描述紧急出口的状况。`

        const exitResult = await ctx.tools.vision_analyze({
          image_path: args.image_path,
          query: exitQuery,
          detail_level: args.detail_level || "standard"
        })

        // 解析紧急出口状态
        // Parse emergency exit status
        try {
          const exitData = JSON.parse(exitResult.output || exitResult)
          const description = exitData.answer || exitData.description || ""

          // 检查出口是否被阻挡
          // Check if exits are blocked
          const blockedKeywords = ["阻挡", "堆放", "堵塞", "封闭", "锁"]
          const isBlocked = blockedKeywords.some(kw => description.includes(kw))

          // 检查出口标志
          // Check exit signs
          const hasSign = description.includes("标志") || description.includes("指示")

          emergencyExits = {
            count: hasSign ? 1 : 0,
            clear: !isBlocked,
            description: isBlocked ? "出口通道被阻挡" : (hasSign ? "看到紧急出口标志" : "未明显看到紧急出口")
          }

        } catch (e) {
          emergencyExits = {
            count: 0,
            clear: false,
            description: "紧急出口检测失败"
          }
        }
      }

      // 7. 计算消防安全评分
      // Calculate fire safety score
      let scoreDeduction = 0

      // 火灾隐患扣分
      // Deduct points for fire hazards
      for (const hazard of fireHazards) {
        switch (hazard.severity) {
          case "critical": scoreDeduction += 30; break
          case "high": scoreDeduction += 20; break
          case "medium": scoreDeduction += 10; break
          case "low": scoreDeduction += 5; break
        }
      }

      // 消防设备扣分
      // Deduct points for missing/blocked equipment
      for (const equip of equipmentStatus) {
        if (equip.status === "missing") scoreDeduction += 15
        if (equip.status === "blocked") scoreDeduction += 10
        if (equip.status === "expired") scoreDeduction += 10
      }

      // 紧急出口扣分
      // Deduct points for blocked exits
      if (!emergencyExits.clear) scoreDeduction += 20
      if (emergencyExits.count === 0) scoreDeduction += 10

      const safetyScore = Math.max(0, Math.min(100, 100 - scoreDeduction))

      // 8. 构建消防安全报告
      // Build fire safety report
      const report: FireSafetyReport = {
        fire_hazards: fireHazards,
        equipment_status: equipmentStatus,
        emergency_exits: emergencyExits,
        safety_score: safetyScore,
        timestamp: new Date().toISOString()
      }

      // 9. 构建人类可读的输出
      // Build human-readable output
      let output = `=== 消防安全检测报告 (Fire Safety Report) ===\n\n`

      output += `--- 火灾隐患 (Fire Hazards) ---\n`
      if (fireHazards.length > 0) {
        for (const hazard of fireHazards) {
          const severityLabels: Record<string, string> = {
            low: "低",
            medium: "中",
            high: "高",
            critical: "严重"
          }
          output += `\n[${severityLabels[hazard.severity]}] ${hazard.description}`
          if (hazard.location) {
            output += ` (${hazard.location})`
          }
        }
      } else {
        output += "\n未检测到明显火灾隐患"
      }

      output += `\n\n--- 消防设备 (Fire Equipment) ---\n`
      if (equipmentStatus.length > 0) {
        for (const equip of equipmentStatus) {
          const equipNames: Record<string, string> = {
            fire_extinguisher: "灭火器",
            fire_hydrant: "消火栓",
            safety_signs: "消防标志",
            alarm: "报警器"
          }
          const statusLabels: Record<string, string> = {
            present: "✓ 存在",
            missing: "✗ 缺失",
            blocked: "✗ 被遮挡",
            expired: "✗ 过期"
          }
          const name = equipNames[equip.type] || equip.type
          output += `\n${name}: ${statusLabels[equip.status]}`
          if (equip.description) {
            output += ` - ${equip.description}`
          }
        }
      } else {
        output += "\n未检测消防设备"
      }

      output += `\n\n--- 紧急出口 (Emergency Exits) ---\n`
      output += `出口数量: ${emergencyExits.count}\n`
      output += `通道状态: ${emergencyExits.clear ? "✓ 畅通" : "✗ 被阻挡"}\n`
      if (emergencyExits.description) {
        output += `说明: ${emergencyExits.description}`
      }

      output += `\n\n--- 消防安全评分 (Safety Score) ---\n`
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

      // 10. 返回结果
      // Return result
      return {
        title: "消防安全检测报告 (Fire Safety Report)",
        output: output,
        metadata: {
          check_types: checkTypes,
          fire_hazards_count: fireHazards.length,
          equipment_count: equipmentStatus.length,
          exits_clear: emergencyExits.clear,
          safety_score: safetyScore,
          report: report
        }
      }
    }
  })
}
