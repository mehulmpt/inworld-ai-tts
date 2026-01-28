import CryptoJS from 'crypto-js'

const TOKEN_ENDPOINT = 'https://api.inworld.ai/auth/v1/tokens/token:generate'
const HOST = 'api.inworld.ai'

interface TokenResponse {
	token: string
	type: string
	expirationTime: string
	sessionId: string
}

let cachedToken: { token: string; expiresAt: Date } | null = null

function generateNonce(): string {
	const array = new Uint8Array(16)
	crypto.getRandomValues(array)
	return Array.from(array, b => b.toString(16).padStart(2, '0')).join('')
}

function formatDateTime(date: Date): string {
	return date.toISOString().replace(/[-:T]/g, '').slice(0, 14)
}

function getSignatureKey(secret: string, params: string[]): string {
	let signature: CryptoJS.lib.WordArray | string = `IW1${secret}`

	for (const param of params) {
		signature = CryptoJS.HmacSHA256(param, signature)
	}

	return CryptoJS.HmacSHA256('iw1_request', signature).toString(CryptoJS.enc.Hex)
}

function generateAuthHeader(apiKey: string, apiSecret: string): string {
	const dateTime = formatDateTime(new Date())
	const nonce = generateNonce()
	const method = 'ai.inworld.engine.WorldEngine/GenerateToken'

	const signature = getSignatureKey(apiSecret, [dateTime, HOST, method, nonce])

	return `IW1-HMAC-SHA256 ApiKey=${apiKey},DateTime=${dateTime},Nonce=${nonce},Signature=${signature}`
}

export async function getJwtToken(
	apiKey: string,
	apiSecret: string,
	workspaceId: string
): Promise<string> {
	// Check cache
	if (cachedToken && cachedToken.expiresAt > new Date()) {
		return cachedToken.token
	}

	const authHeader = generateAuthHeader(apiKey, apiSecret)
	const workspaceName = `workspaces/${workspaceId}`

	const response = await fetch(TOKEN_ENDPOINT, {
		method: 'POST',
		headers: {
			Authorization: authHeader,
			'Content-Type': 'application/json'
		},
		body: JSON.stringify({
			key: apiKey,
			resources: [workspaceName]
		})
	})

	if (!response.ok) {
		const errorText = await response.text()
		throw new Error(`Token generation failed (${response.status}): ${errorText}`)
	}

	const data: TokenResponse = await response.json()

	// Cache the token (expire 5 minutes before actual expiration)
	cachedToken = {
		token: data.token,
		expiresAt: new Date(new Date(data.expirationTime).getTime() - 5 * 60 * 1000)
	}

	return data.token
}
