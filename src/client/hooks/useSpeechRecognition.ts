import { useState, useCallback, useRef, useEffect } from 'react'

interface SpeechRecognitionEvent extends Event {
	results: SpeechRecognitionResultList
	resultIndex: number
}

interface SpeechRecognitionErrorEvent extends Event {
	error: string
	message: string
}

interface SpeechRecognition extends EventTarget {
	continuous: boolean
	interimResults: boolean
	lang: string
	start(): void
	stop(): void
	abort(): void
	onresult: ((event: SpeechRecognitionEvent) => void) | null
	onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
	onend: (() => void) | null
	onstart: (() => void) | null
}

declare global {
	interface Window {
		SpeechRecognition: new () => SpeechRecognition
		webkitSpeechRecognition: new () => SpeechRecognition
	}
}

export interface UseSpeechRecognitionResult {
	isListening: boolean
	transcript: string
	interimTranscript: string
	startListening: () => void
	stopListening: () => void
	isSupported: boolean
	error: string | null
}

export function useSpeechRecognition(
	onFinalTranscript?: (transcript: string) => void
): UseSpeechRecognitionResult {
	const [isListening, setIsListening] = useState(false)
	const [transcript, setTranscript] = useState('')
	const [interimTranscript, setInterimTranscript] = useState('')
	const [error, setError] = useState<string | null>(null)

	const recognitionRef = useRef<SpeechRecognition | null>(null)
	const onFinalTranscriptRef = useRef(onFinalTranscript)

	useEffect(() => {
		onFinalTranscriptRef.current = onFinalTranscript
	}, [onFinalTranscript])

	const isSupported =
		typeof window !== 'undefined' &&
		('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)

	const startListening = useCallback(() => {
		if (!isSupported) {
			setError('Speech recognition not supported in this browser')
			return
		}

		const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
		const recognition = new SpeechRecognition()

		recognition.continuous = true
		recognition.interimResults = true
		recognition.lang = 'en-US'

		recognition.onstart = () => {
			setIsListening(true)
			setError(null)
		}

		recognition.onresult = (event: SpeechRecognitionEvent) => {
			let interim = ''
			let final = ''

			for (let i = event.resultIndex; i < event.results.length; i++) {
				const result = event.results[i]
				if (result) {
					const transcriptText = result[0]?.transcript || ''
					if (result.isFinal) {
						final += transcriptText
					} else {
						interim += transcriptText
					}
				}
			}

			if (final) {
				setTranscript(final)
				setInterimTranscript('')
				onFinalTranscriptRef.current?.(final)
			} else {
				setInterimTranscript(interim)
			}
		}

		recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
			setError(event.error)
			setIsListening(false)
		}

		recognition.onend = () => {
			setIsListening(false)
		}

		recognitionRef.current = recognition
		recognition.start()
	}, [isSupported])

	const stopListening = useCallback(() => {
		if (recognitionRef.current) {
			recognitionRef.current.stop()
			recognitionRef.current = null
		}
		setIsListening(false)
	}, [])

	return {
		isListening,
		transcript,
		interimTranscript,
		startListening,
		stopListening,
		isSupported,
		error
	}
}
