import { tool } from "@opencode-ai/plugin"

/**
 * Report Generator Tool
 * 报告生成工具
 *
 * This tool generates safety assessment reports in various formats.
 * Supports PDF and CSV export for assessment results.
 *
 * Implements requirement 3.4: Report generation and export.
 */

/**
 * 报告生成工具输入参数
 */
interface AssessmentResult {
  image_id?: string
  recognition_id?: string
  scene_context?: any
  detected_risks?: any[]
  overall_score?: number
  recommendations?: string[]
}

export default tool({
  description: "生成安全评估报告，支持 PDF 和 CSV 格式导出。根据评估结果生成结构化的安全分析报告，包含场景描述、识别的风险、整改建议等内容。",
  args: {
    assessment_result: tool.schema.object({
      image_id: tool.schema.string().optional(),
      recognition_id: tool.schema.string().optional(),
      scene_context: tool.schema.any().optional(),
      detected_risks: tool.schema.array(tool.schema.any()).optional(),
      overall_score: tool.schema.number().optional(),
      recommendations: tool.schema.array(tool.schema.string()).optional()
    }).describe("评估结果数据"),
    format: tool.schema.enum(["pdf", "csv"]).default("pdf").describe("报告格式"),
    type: tool.schema.enum(["assessment", "daily", "weekly", "monthly", "custom"]).optional().describe("报告类型"),
    title: tool.schema.string().optional().describe("报告标题")
  },
  async execute(args) {
    const apiEndpoint = process.env.REPORT_API_URL || 'http://localhost:8000/api/v1/reports'

    try {
      const requestBody: any = {
        type: args.type || 'assessment',
        format: args.format,
        assessment_data: args.assessment_result
      }

      if (args.title) {
        requestBody.title = args.title
      }

      if (!args.title) {
        const imageId = args.assessment_result.image_id || args.assessment_result.recognition_id
        requestBody.title = `安全评估报告 - ${imageId || new Date().toLocaleDateString('zh-CN')}`
      }

      const response = await fetch(`${apiEndpoint}/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(requestBody)
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`Report generation API error (${response.status}): ${errorText}`)
      }

      const apiResponse = await response.json()
      const taskId = apiResponse.data?.task_id || apiResponse.task_id
      const reportId = apiResponse.data?.report_id || apiResponse.report_id

      if (!taskId) {
        throw new Error('No task_id returned from report generation API')
      }

      return `报告生成任务已成功创建\n任务ID: ${taskId}\n报告ID: ${reportId || 'pending'}\n状态: ${apiResponse.data?.status || apiResponse.status || 'queued'}\n${reportId ? '报告已生成完成' : '报告正在异步生成中，请使用 task_id 查询任务状态'}`

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '未知错误'
      return `无法生成报告: ${errorMessage}\n\n可能的原因:\n- 报告服务未启动或不可访问\n- 评估结果数据格式不正确\n- 网络连接问题\n- API端点配置错误\n\n请检查配置或稍后重试。`
    }
  }
})
