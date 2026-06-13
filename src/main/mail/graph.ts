import type { GraphMessage, SendMailInput } from '../../shared/types'

interface TokenCache {
  accessToken: string
  expiresAt: number
}

const tokenCache = new Map<string, TokenCache>()

export type OnTokenRotated = (clientId: string, newRefreshToken: string) => void

let onTokenRotatedCallback: OnTokenRotated | null = null

export function setOnTokenRotated(cb: OnTokenRotated | null): void {
  onTokenRotatedCallback = cb
}

async function getAccessToken(clientId: string, refreshToken: string): Promise<string> {
  const cacheKey = `${clientId}:${refreshToken.slice(0, 20)}`
  const cached = tokenCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.accessToken
  }

  const params = new URLSearchParams({
    client_id: clientId,
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    scope:
      'https://graph.microsoft.com/Mail.Read https://graph.microsoft.com/Mail.Send offline_access'
  })

  const resp = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  })

  if (!resp.ok) {
    const text = await resp.text()
    throw new Error(`Token exchange failed (${resp.status}): ${text}`)
  }

  const data = (await resp.json()) as {
    access_token: string
    expires_in: number
    refresh_token?: string
  }
  tokenCache.set(cacheKey, {
    accessToken: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000
  })

  if (data.refresh_token && data.refresh_token !== refreshToken && onTokenRotatedCallback) {
    onTokenRotatedCallback(clientId, data.refresh_token)
  }

  return data.access_token
}

async function graphFetch(
  accessToken: string,
  path: string,
  init?: RequestInit
): Promise<Response> {
  const resp = await fetch(`https://graph.microsoft.com/v1.0${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  })
  if (!resp.ok) {
    const text = await resp.text()
    throw new Error(`Graph API error (${resp.status}): ${text}`)
  }
  return resp
}

interface GraphApiMessage {
  id: string
  subject: string | null
  from?: { emailAddress?: { name?: string; address?: string } }
  toRecipients?: Array<{ emailAddress?: { address?: string } }>
  receivedDateTime?: string
  bodyPreview?: string
  body?: { contentType?: string; content?: string }
  isRead?: boolean
}

export async function graphListMessages(
  clientId: string,
  refreshToken: string,
  top = 30
): Promise<GraphMessage[]> {
  const token = await getAccessToken(clientId, refreshToken)
  const resp = await graphFetch(
    token,
    `/me/messages?$top=${top}&$orderby=receivedDateTime desc&$select=id,subject,from,toRecipients,receivedDateTime,bodyPreview,isRead`
  )
  const data = (await resp.json()) as { value: GraphApiMessage[] }
  return (data.value ?? []).map((m) => ({
    id: m.id,
    subject: m.subject ?? '',
    from: m.from?.emailAddress?.address ?? '',
    to: (m.toRecipients ?? []).map((r) => r.emailAddress?.address ?? '').join(', '),
    date: m.receivedDateTime ?? '',
    bodyPreview: m.bodyPreview ?? '',
    body: '',
    isRead: m.isRead ?? false
  }))
}

export async function graphGetMessage(
  clientId: string,
  refreshToken: string,
  messageId: string
): Promise<GraphMessage> {
  const token = await getAccessToken(clientId, refreshToken)
  const resp = await graphFetch(
    token,
    `/me/messages/${messageId}?$select=id,subject,from,toRecipients,receivedDateTime,bodyPreview,body,isRead`
  )
  const m = (await resp.json()) as GraphApiMessage
  return {
    id: m.id,
    subject: m.subject ?? '',
    from: m.from?.emailAddress?.address ?? '',
    to: (m.toRecipients ?? []).map((r) => r.emailAddress?.address ?? '').join(', '),
    date: m.receivedDateTime ?? '',
    bodyPreview: m.bodyPreview ?? '',
    body: m.body?.content ?? '',
    isRead: m.isRead ?? false
  }
}

export async function graphSendMail(
  clientId: string,
  refreshToken: string,
  mail: SendMailInput
): Promise<void> {
  const token = await getAccessToken(clientId, refreshToken)
  const toRecipients = mail.to
    .split(/[,;]/)
    .map((a) => a.trim())
    .filter(Boolean)
    .map((address) => ({ emailAddress: { address } }))

  const message: Record<string, unknown> = {
    subject: mail.subject,
    body: {
      contentType: mail.html ? 'HTML' : 'Text',
      content: mail.html || mail.text || ''
    },
    toRecipients
  }

  if (mail.cc) {
    message.ccRecipients = mail.cc
      .split(/[,;]/)
      .map((a) => a.trim())
      .filter(Boolean)
      .map((address) => ({ emailAddress: { address } }))
  }

  await graphFetch(token, '/me/sendMail', {
    method: 'POST',
    body: JSON.stringify({ message, saveToSentItems: true })
  })
}

export async function graphVerifyConnection(clientId: string, refreshToken: string): Promise<void> {
  const token = await getAccessToken(clientId, refreshToken)
  await graphFetch(token, '/me?$select=mail')
}
