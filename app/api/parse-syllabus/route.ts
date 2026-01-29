import { NextResponse, type NextRequest } from "next/server"
import { createGoogleGenerativeAI } from "@ai-sdk/google"
import { generateText } from "ai"

export const runtime = "nodejs"

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { text: string }
    const text = (body?.text || "").toString()
    if (!text || text.trim().length < 10) {
      return NextResponse.json({ error: "Provide syllabus text" }, { status: 400 })
    }

    // Header override for testing; fallback to env
    const headerKey = request.headers.get("x-ggai-key") || request.headers.get("x-api-key")
    const apiKey = (headerKey && headerKey.trim()) || process.env.GOOGLE_GENERATIVE_AI_API_KEY || ""
    if (!apiKey) {
      return NextResponse.json({ error: "Missing GOOGLE_GENERATIVE_AI_API_KEY (header x-ggai-key or .env.local)" }, { status: 401 })
    }

    // Truncate extremely large inputs to keep under token limits
    const maxChars = 120_000
    const clipped = text.length > maxChars ? text.slice(0, maxChars) : text

    const google = createGoogleGenerativeAI({ apiKey })
    const prompt = `You are an academic planner assistant. Extract a clean list of syllabus items from the text below.
Return ONLY valid JSON array where each item is: {"subject": string, "topic": string, "hours": number}.
If hours are not given, infer a small integer (1-3) realistically.

Syllabus text:\n${clipped}`

    let resp
    try {
      resp = await generateText({
        model: google("gemini-2.5-flash"),
        temperature: 0.1,
        prompt,
      })
    } catch (e: any) {
      return NextResponse.json({ error: e?.message || "Gemini request failed" }, { status: 502 })
    }

    let parsed
    try {
      parsed = JSON.parse(resp.text)
    } catch {
      const match = resp.text.match(/\[[\s\S]*\]/)
      if (!match) return NextResponse.json({ error: "AI did not return JSON", raw: resp.text }, { status: 502 })
      try {
        parsed = JSON.parse(match[0])
      } catch {
        return NextResponse.json({ error: "Failed to parse AI JSON", raw: resp.text }, { status: 502 })
      }
    }

    if (!Array.isArray(parsed)) return NextResponse.json({ error: "Unexpected AI output" }, { status: 502 })

    // Quick shape validation
    const cleaned = parsed
      .map((it: any) => ({
        subject: String(it?.subject || "").trim(),
        topic: String(it?.topic || "").trim(),
        hours: Number(it?.hours) > 0 ? Number(it?.hours) : 1,
      }))
      .filter((x: any) => x.subject && x.topic)

    if (!cleaned.length) return NextResponse.json({ error: "No items extracted" }, { status: 422 })

    return NextResponse.json({ items: cleaned })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to parse syllabus" }, { status: 500 })
  }
}
