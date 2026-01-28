import { tool } from "@opencode-ai/plugin"

/**
 * 场景视觉理解工具
 * 调用多模态大模型对图片进行初步场景分析
 */
export default tool({
  description: "分析图片中的场景，提取人员、设备、环境、行为等要素",
  args: {
    image_path: tool.schema.string().describe("图片文件路径"),
    detail_level: tool.schema.enum(["basic", "standard", "detailed"]).default("standard").describe("分析详细程度")
  },
  async execute(args) {
    const imageBuffer = await Bun.file(args.image_path).arrayBuffer()
    const base64Image = Buffer.from(imageBuffer).toString('base64')

    const prompts: Record<string, string> = {
      basic: "请简要描述这张图片中的场景，列出主要要素：人员、设备、环境。",
      standard: "请详细描述这张图片中的场景，包括：1)人员数量和状态 2)设备类型和状况 3)环境特征 4)正在进行的活动",
      detailed: "请非常详细地分析这张图片：描述所有可见的人员、设备、环境因素、潜在风险点，以及任何需要进一步确认的细节。"
    }

    const response = await fetch('http://localhost:8000/api/v1/vision/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: base64Image,
        prompt: prompts[args.detail_level],
        model: 'qwen-vl-max'
      })
    })

    const result = await response.json()
    return JSON.stringify(result, null, 2)
  }
})
