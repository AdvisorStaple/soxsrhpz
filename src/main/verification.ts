import type { VerificationCode, GraphMessage } from '../shared/types'

const CODE_PATTERNS = [
  // Chinese patterns
  /验证码[：:]\s*(\d{4,8})/,
  /验证码\s*[是为]\s*(\d{4,8})/,
  /(?:您的|你的)?验证码\s*(\d{4,8})/,
  /code[：:]\s*(\d{4,8})/i,
  // English patterns
  /verification\s*code[：:\s]+(\d{4,8})/i,
  /your\s*code\s*(?:is)?[：:\s]+(\d{4,8})/i,
  /one[- ]time\s*(?:pass)?code[：:\s]+(\d{4,8})/i,
  /OTP[：:\s]+(\d{4,8})/i,
  /pin[：:\s]+(\d{4,8})/i,
  /security\s*code[：:\s]+(\d{4,8})/i,
  /confirm(?:ation)?\s*code[：:\s]+(\d{4,8})/i,
  /(?:use|enter|input)\s+(\d{4,8})\s+(?:as|to|for)/i,
  // Bare code in subject
  /\b(\d{4,8})\b/
]

function stripHtml(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

export function extractVerificationCode(
  subject: string,
  body: string,
  bodyPreview?: string
): string | null {
  const textsToSearch = [subject, bodyPreview ?? '', stripHtml(body), body]

  for (const text of textsToSearch) {
    if (!text) continue
    for (const pattern of CODE_PATTERNS) {
      const match = pattern.exec(text)
      if (match?.[1]) {
        const code = match[1]
        // Skip if it looks like a year, phone number, or too common
        if (code.length >= 4 && !/^(19|20)\d{2}$/.test(code)) {
          return code
        }
      }
    }
  }
  return null
}

export function extractCodesFromMessages(
  email: string,
  messages: GraphMessage[]
): VerificationCode[] {
  const codes: VerificationCode[] = []
  for (const msg of messages) {
    const code = extractVerificationCode(msg.subject, msg.body, msg.bodyPreview)
    if (code) {
      codes.push({
        email,
        code,
        subject: msg.subject,
        from: msg.from,
        receivedAt: msg.date,
        extractedAt: Date.now()
      })
    }
  }
  return codes
}
