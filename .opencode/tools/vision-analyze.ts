import { tool } from "@opencode-ai/plugin"

/**
 * 视觉分析工具
 * Vision Analysis Tool
 *
 * 使用多模态大模型分析图像，提取场景信息、识别安全风险。
 * Uses multimodal LLM to analyze images, extract scene information, and identify safety risks.
 */

/**
 * 检测到的对象
 */
interface DetectedObject {
  /** 对象类型 */
  type: string
  /** 对象描述 */
  description: string
  /** 位置信息 */
  location?: string
  /** 置信度 */
  confidence?: number
}

/**
 * VisionOutput 接口
 * 视觉分析工具输出结果
 */
interface VisionOutput {
  /** 场景描述 */
  description: string
  /** 检测到的对象列表 */
  detected_objects?: DetectedObject[]
  /** 回答内容 */
  answer: string
  /** 置信度 */
  confidence?: number
  /** 使用的模型 */
  model?: string
  /** 时间戳 */
  timestamp?: string
}

export default tool({
  description: "分析图像中的场景，识别人员、设备、环境、行为等安全相关要素",
  args: {
    image_path: tool.schema.string().describe("图片文件路径 (Image file path)"),
    query: tool.schema.string().optional().describe("具体的视觉查询问题，例如'检查人员是否佩戴安全帽' (Specific visual query)"),
    detail_level: tool.schema.enum(["basic", "standard", "detailed"])
      .default("standard")
      .describe("分析详细程度 (Analysis detail level)"),
    focus_areas: tool.schema.array(tool.schema.string()).optional().describe("关注区域列表，例如['ppe', 'fire_safety'] (Focus areas)")
  },
  async execute(args) {
    // 参数验证
    // Validate parameters
    if (!args.image_path) {
      throw new Error("image_path is required")
    }

    // 1. 读取图片并转换为 base64
    // Read image and convert to base64
    const imageBuffer = await Bun.file(args.image_path).arrayBuffer()
    const base64Image = Buffer.from(imageBuffer).toString('base64')

    // 2. 构建分析提示词
    // Build analysis prompt
    let prompt = args.query || "请分析这张图片中的安全场景"

    // 根据详细程度调整提示词
    // Adjust prompt based on detail level
    const detailModifiers: Record<string, string> = {
      basic: "简要列出主要的安全要素。",
      standard: "详细描述人员、设备、环境和行为，识别潜在的安全隐患。",
      detailed: "非常详细地分析所有可见要素，包括细节、潜在风险点和需要进一步确认的信息。"
    }
    prompt += " " + detailModifiers[args.detail_level || "standard"]

    // 如果有 focus_areas，添加到提示词中
    // Add focus_areas to prompt if provided
    if (args.focus_areas && args.focus_areas.length > 0) {
      prompt += ` 特别关注：${args.focus_areas.join("、")}`
    }

    // 3. 获取环境变量
    // Get environment variables
    const visionModel = process.env.VISION_MODEL || "glm-4.6v-flash"
    const visionProvider = process.env.VISION_MODEL_PROVIDER || "zhipuai"

    // 4. 构建请求参数
    // Build request parameters
    const requestBody = {
      image: base64Image,
      prompt: prompt,
      model: visionModel,
      provider: visionProvider,
      temperature: 0.3,
      max_tokens: 4096
    }

    // 5. 调用视觉服务（通过 API 网关）
    // Call vision service (via API Gateway)
    const apiUrl = process.env.API_GATEWAY_URL || 'http://localhost:1281'
    const response = await fetch(`${apiUrl}/api/v1/vision/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Vision analysis failed: ${response.status} ${response.statusText} - ${errorText}`)
    }

    const result = await response.json()

    // 6. 构建标准化的 VisionOutput
    // Build standardized VisionOutput
    const visionOutput: VisionOutput = {
      description: result.description || result.answer || "分析完成",
      detected_objects: result.detected_objects || result.objects || undefined,
      answer: result.answer || result.description || "",
      confidence: result.confidence,
      model: result.model || requestBody.model,
      timestamp: result.timestamp || new Date().toISOString()
    }

    // 7. 返回格式化结果
    // Return formatted result
    return JSON.stringify(visionOutput, null, 2)
  }
})
