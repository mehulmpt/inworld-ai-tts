const TTS_ENDPOINT = 'https://api.inworld.ai/tts/v1/voice'

interface TTSOptions {
	voiceId?: string
	modelId?: string
	sampleRateHertz?: number
}

function pcmToWav(pcmData: Uint8Array, sampleRate: number): ArrayBuffer {
	const numChannels = 1
	const bitsPerSample = 16
	const byteRate = (sampleRate * numChannels * bitsPerSample) / 8
	const blockAlign = (numChannels * bitsPerSample) / 8
	const dataSize = pcmData.length
	const headerSize = 44
	const totalSize = headerSize + dataSize

	const buffer = new ArrayBuffer(totalSize)
	const view = new DataView(buffer)

	// RIFF header
	view.setUint32(0, 0x52494646, false) // "RIFF"
	view.setUint32(4, totalSize - 8, true) // File size - 8
	view.setUint32(8, 0x57415645, false) // "WAVE"

	// fmt chunk
	view.setUint32(12, 0x666d7420, false) // "fmt "
	view.setUint32(16, 16, true) // Chunk size
	view.setUint16(20, 1, true) // Audio format (PCM)
	view.setUint16(22, numChannels, true)
	view.setUint32(24, sampleRate, true)
	view.setUint32(28, byteRate, true)
	view.setUint16(32, blockAlign, true)
	view.setUint16(34, bitsPerSample, true)

	// data chunk
	view.setUint32(36, 0x64617461, false) // "data"
	view.setUint32(40, dataSize, true)

	// Copy PCM data
	const uint8View = new Uint8Array(buffer)
	uint8View.set(pcmData, headerSize)

	return buffer
}

export async function synthesizeSpeech(
	text: string,
	jwtToken: string,
	options: TTSOptions = {}
): Promise<ArrayBuffer> {
	const { voiceId = 'Ashley', modelId = 'inworld-tts-1.5-max', sampleRateHertz = 22050 } = options

	const response = await fetch(TTS_ENDPOINT, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${jwtToken}`,
			'Content-Type': 'application/json'
		},
		body: JSON.stringify({
			text,
			voiceId,
			modelId,
			audioConfig: {
				audioEncoding: 'LINEAR16',
				sampleRateHertz
			}
		})
	})

	if (!response.ok) {
		const errorText = await response.text()
		throw new Error(`TTS API failed (${response.status}): ${errorText}`)
	}

	// Response contains JSON with audioContent as base64
	const data = await response.json()

	if (!data.audioContent) {
		throw new Error('No audio content in TTS response')
	}

	// Decode base64 audio content (LINEAR16 PCM)
	const binaryString = atob(data.audioContent)
	const pcmData = new Uint8Array(binaryString.length)
	for (let i = 0; i < binaryString.length; i++) {
		pcmData[i] = binaryString.charCodeAt(i)
	}

	// Convert PCM to WAV for browser playback
	return pcmToWav(pcmData, sampleRateHertz)
}
