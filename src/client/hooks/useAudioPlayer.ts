import { useState, useCallback, useRef, useEffect } from 'react'

export interface UseAudioPlayerResult {
	isPlaying: boolean
	playAudio: (base64Audio: string) => Promise<void>
	stopAudio: () => void
	error: string | null
}

export function useAudioPlayer(): UseAudioPlayerResult {
	const [isPlaying, setIsPlaying] = useState(false)
	const [error, setError] = useState<string | null>(null)

	const audioContextRef = useRef<AudioContext | null>(null)
	const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null)

	const stopAudio = useCallback(() => {
		if (sourceNodeRef.current) {
			try {
				sourceNodeRef.current.stop()
			} catch {
				// Ignore errors if already stopped
			}
			sourceNodeRef.current = null
		}
		setIsPlaying(false)
	}, [])

	const playAudio = useCallback(
		async (base64Audio: string): Promise<void> => {
			return new Promise((resolve, reject) => {
				try {
					setError(null)
					stopAudio()

					// Initialize AudioContext if needed
					if (!audioContextRef.current) {
						audioContextRef.current = new AudioContext()
					}

					const audioContext = audioContextRef.current

					// Resume context if suspended (browser autoplay policy)
					const play = async () => {
						if (audioContext.state === 'suspended') {
							await audioContext.resume()
						}

						// Decode base64 to ArrayBuffer
						const binaryString = atob(base64Audio)
						const bytes = new Uint8Array(binaryString.length)
						for (let i = 0; i < binaryString.length; i++) {
							bytes[i] = binaryString.charCodeAt(i)
						}

						// Decode audio data
						const audioBuffer = await audioContext.decodeAudioData(bytes.buffer)

						// Create source node and play
						const sourceNode = audioContext.createBufferSource()
						sourceNode.buffer = audioBuffer
						sourceNode.connect(audioContext.destination)

						// Resolve promise when audio FINISHES playing
						sourceNode.onended = () => {
							setIsPlaying(false)
							sourceNodeRef.current = null
							resolve()
						}

						sourceNodeRef.current = sourceNode
						setIsPlaying(true)
						sourceNode.start(0)
					}

					play().catch(reject)
				} catch (e) {
					const errorMessage = e instanceof Error ? e.message : 'Failed to play audio'
					setError(errorMessage)
					setIsPlaying(false)
					console.error('Audio playback error:', e)
					reject(e)
				}
			})
		},
		[stopAudio]
	)

	// Cleanup AudioContext on unmount
	useEffect(() => {
		return () => {
			if (sourceNodeRef.current) {
				try {
					sourceNodeRef.current.stop()
				} catch {
					// Ignore errors if already stopped
				}
			}
			if (audioContextRef.current) {
				audioContextRef.current.close()
			}
		}
	}, [])

	return {
		isPlaying,
		playAudio,
		stopAudio,
		error
	}
}
