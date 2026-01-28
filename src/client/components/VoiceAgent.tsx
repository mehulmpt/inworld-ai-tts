import { useState, useCallback, useEffect, useRef } from 'react'
import dayjs from 'dayjs'
import { useSpeechRecognition } from '../hooks/useSpeechRecognition'
import { useWebSocket, type Message, type Task } from '../hooks/useWebSocket'
import { useAudioPlayer } from '../hooks/useAudioPlayer'
import { voices, DEFAULT_VOICE_ID, VOICE_STORAGE_KEY } from '../data/voices'

type AgentState = 'idle' | 'listening' | 'thinking' | 'speaking'

interface TaskFormData {
	title: string
	dueDate: string
	dueTime: string
	description: string
}

const emptyForm: TaskFormData = {
	title: '',
	dueDate: '',
	dueTime: '',
	description: ''
}

export function VoiceAgent() {
	const [agentState, setAgentState] = useState<AgentState>('idle')
	const [textInput, setTextInput] = useState('')
	const [error, setError] = useState<string | null>(null)
	const [lastResponse, setLastResponse] = useState<string | null>(null)
	const [voiceId, setVoiceId] = useState<string>(() => {
		if (typeof window !== 'undefined') {
			return localStorage.getItem(VOICE_STORAGE_KEY) || DEFAULT_VOICE_ID
		}
		return DEFAULT_VOICE_ID
	})

	// Day navigation
	const [selectedDate, setSelectedDate] = useState(() => dayjs().format('YYYY-MM-DD'))

	// Task form state
	const [showAddForm, setShowAddForm] = useState(false)
	const [editingTask, setEditingTask] = useState<Task | null>(null)
	const [formData, setFormData] = useState<TaskFormData>(emptyForm)

	const stopListeningRef = useRef<(() => void) | null>(null)
	const startListeningRef = useRef<(() => void) | null>(null)
	const isListeningRef = useRef<boolean>(false)
	const pendingResponseRef = useRef<string | null>(null)
	const wasListeningRef = useRef<boolean>(false)
	const errorTimeoutRef = useRef<number | null>(null)

	const audioPlayer = useAudioPlayer()

	// Auto-dismiss error after 5 seconds
	useEffect(() => {
		if (error) {
			if (errorTimeoutRef.current) {
				clearTimeout(errorTimeoutRef.current)
			}
			errorTimeoutRef.current = window.setTimeout(() => {
				setError(null)
			}, 5000)
		}
		return () => {
			if (errorTimeoutRef.current) {
				clearTimeout(errorTimeoutRef.current)
			}
		}
	}, [error])

	const handleVoiceChange = useCallback((newVoiceId: string) => {
		setVoiceId(newVoiceId)
		localStorage.setItem(VOICE_STORAGE_KEY, newVoiceId)
	}, [])

	const handleWebSocketMessage = useCallback(
		(message: Message) => {
			if (message.type === 'response' && message.text) {
				pendingResponseRef.current = message.text
			} else if (message.type === 'audio' && message.audio) {
				if (pendingResponseRef.current) {
					setLastResponse(pendingResponseRef.current)
					pendingResponseRef.current = null
				}
				setAgentState('speaking')
				void audioPlayer.playAudio(message.audio).then(() => {
					if (wasListeningRef.current) {
						wasListeningRef.current = false
						setTimeout(() => {
							startListeningRef.current?.()
							setAgentState('listening')
						}, 500)
					} else {
						setAgentState('idle')
					}
				})
			} else if (message.type === 'error' && message.text) {
				setError(message.text)
				pendingResponseRef.current = null
				if (wasListeningRef.current) {
					wasListeningRef.current = false
					setTimeout(() => {
						startListeningRef.current?.()
						setAgentState('listening')
					}, 500)
				} else {
					setAgentState('idle')
				}
			}
		},
		[audioPlayer]
	)

	const wsUrl = `ws://${window.location.host}/ws`
	const {
		isConnected,
		sendMessage,
		todayTasks,
		upcomingTasks,
		addTask,
		updateTask,
		completeTask,
		uncompleteTask,
		deleteTask
	} = useWebSocket(wsUrl, handleWebSocketMessage)

	const handleTranscript = useCallback(
		(transcript: string) => {
			wasListeningRef.current = isListeningRef.current
			stopListeningRef.current?.()
			setAgentState('thinking')
			sendMessage({ type: 'transcript', text: transcript, voiceId })
		},
		[sendMessage, voiceId]
	)

	const speechRecognition = useSpeechRecognition(handleTranscript)

	useEffect(() => {
		stopListeningRef.current = speechRecognition.stopListening
		startListeningRef.current = speechRecognition.startListening
		isListeningRef.current = speechRecognition.isListening
	}, [
		speechRecognition.stopListening,
		speechRecognition.startListening,
		speechRecognition.isListening
	])

	// Auto-start voice mode if ?voice=1 is in URL (from notification click)
	useEffect(() => {
		const params = new URLSearchParams(window.location.search)
		if (params.get('voice') === '1' && isConnected && speechRecognition.isSupported) {
			const newUrl = window.location.pathname
			window.history.replaceState({}, '', newUrl)
			setTimeout(() => {
				if (!speechRecognition.isListening) {
					speechRecognition.startListening()
					setAgentState('listening')
				}
			}, 500)
		}
	}, [isConnected, speechRecognition.isSupported, speechRecognition.isListening, speechRecognition.startListening])

	const toggleListening = useCallback(() => {
		if (speechRecognition.isListening) {
			speechRecognition.stopListening()
			wasListeningRef.current = false
			setAgentState('idle')
		} else {
			setError(null)
			speechRecognition.startListening()
			setAgentState('listening')
		}
	}, [speechRecognition])

	const handleTextSubmit = (e: React.FormEvent) => {
		e.preventDefault()
		if (!textInput.trim()) return
		handleTranscript(textInput.trim())
		setTextInput('')
	}

	const effectiveState: AgentState =
		agentState === 'thinking' || agentState === 'speaking'
			? agentState
			: speechRecognition.isListening
				? 'listening'
				: 'idle'

	const getStateLabel = () => {
		switch (effectiveState) {
			case 'listening':
				return 'Listening...'
			case 'thinking':
				return 'Processing...'
			case 'speaking':
				return 'Speaking...'
			default:
				return 'Ready'
		}
	}

	const isDisabled =
		!isConnected ||
		!speechRecognition.isSupported ||
		effectiveState === 'thinking' ||
		effectiveState === 'speaking'
	const displayError = error || speechRecognition.error || audioPlayer.error

	// Combine all tasks and filter by selected date
	const allTasks = [...todayTasks, ...upcomingTasks]
	const uniqueTasks = allTasks.filter((task, index, self) =>
		index === self.findIndex(t => t.id === task.id)
	)
	const selectedDateTasks = uniqueTasks.filter(t => t.due_date === selectedDate)

	// Navigation
	const goToPreviousDay = () => setSelectedDate(dayjs(selectedDate).subtract(1, 'day').format('YYYY-MM-DD'))
	const goToNextDay = () => setSelectedDate(dayjs(selectedDate).add(1, 'day').format('YYYY-MM-DD'))
	const goToToday = () => setSelectedDate(dayjs().format('YYYY-MM-DD'))

	const isToday = selectedDate === dayjs().format('YYYY-MM-DD')
	const isTomorrow = selectedDate === dayjs().add(1, 'day').format('YYYY-MM-DD')
	const isYesterday = selectedDate === dayjs().subtract(1, 'day').format('YYYY-MM-DD')

	const formatSelectedDate = () => {
		if (isToday) return 'Today'
		if (isTomorrow) return 'Tomorrow'
		if (isYesterday) return 'Yesterday'
		return dayjs(selectedDate).format('ddd, MMM D')
	}

	const formatTime = (time: string | null) => {
		if (!time) return null
		const parts = time.split(':')
		const hours = parts[0] ?? '0'
		const minutes = parts[1] ?? '00'
		const h = parseInt(hours, 10)
		const ampm = h >= 12 ? 'PM' : 'AM'
		const h12 = h % 12 || 12
		return `${h12}:${minutes} ${ampm}`
	}

	// Form handlers
	const openAddForm = () => {
		setFormData({ ...emptyForm, dueDate: selectedDate })
		setEditingTask(null)
		setShowAddForm(true)
	}

	const openEditForm = (task: Task) => {
		setFormData({
			title: task.title,
			dueDate: task.due_date,
			dueTime: task.due_time || '',
			description: task.description || ''
		})
		setEditingTask(task)
		setShowAddForm(true)
	}

	const closeForm = () => {
		setShowAddForm(false)
		setEditingTask(null)
		setFormData(emptyForm)
	}

	const handleFormSubmit = (e: React.FormEvent) => {
		e.preventDefault()
		if (!formData.title.trim() || !formData.dueDate) return

		if (editingTask) {
			updateTask(editingTask.id, {
				title: formData.title,
				dueDate: formData.dueDate,
				dueTime: formData.dueTime || null,
				description: formData.description || null
			})
		} else {
			addTask(
				formData.title,
				formData.dueDate,
				formData.dueTime || undefined,
				formData.description || undefined
			)
		}
		closeForm()
	}

	const handleToggleComplete = (task: Task) => {
		if (task.completed) {
			uncompleteTask(task.id)
		} else {
			completeTask(task.id)
		}
	}

	const handleDeleteTask = (taskId: number) => {
		if (confirm('Delete this task?')) {
			deleteTask(taskId)
		}
	}

	const selectedVoice = voices.find(v => v.id === voiceId)

	return (
		<div className="min-h-screen bg-surface-950 flex flex-col">
			{/* Header */}
			<header className="border-b border-surface-800 bg-surface-900/50 backdrop-blur-sm sticky top-0 z-20">
				<div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
					<div className="flex items-center gap-3">
						<div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent-500 to-purple-600 flex items-center justify-center">
							<svg
								className="w-5 h-5 text-white"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
							>
								<path
									strokeLinecap="round"
									strokeLinejoin="round"
									strokeWidth={2}
									d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
								/>
							</svg>
						</div>
						<div>
							<h1 className="text-lg font-semibold text-surface-50">Task Manager</h1>
							<p className="text-xs text-surface-500">Voice-powered assistant</p>
						</div>
					</div>

					<div className="flex items-center gap-3">
						{/* Voice Selector */}
						<div className="relative">
							<select
								value={voiceId}
								onChange={e => handleVoiceChange(e.target.value)}
								className="appearance-none bg-surface-800/50 border border-surface-700 text-surface-200 text-sm rounded-lg pl-3 pr-8 py-1.5 cursor-pointer hover:bg-surface-700/50 focus:outline-none focus:border-accent-500/50"
							>
								{voices.map(voice => (
									<option key={voice.id} value={voice.id}>
										{voice.name}
									</option>
								))}
							</select>
							<div className="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none">
								<svg className="w-4 h-4 text-surface-400" viewBox="0 0 24 24" fill="none">
									<path
										d="M6 9L12 15L18 9"
										stroke="currentColor"
										strokeWidth="2"
										strokeLinecap="round"
										strokeLinejoin="round"
									/>
								</svg>
							</div>
						</div>

						{/* Connection Status */}
						<div
							className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm ${
								isConnected
									? 'bg-green-500/10 text-green-400'
									: 'bg-red-500/10 text-red-400'
							}`}
						>
							<span
								className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-400' : 'bg-red-400'}`}
							/>
							{isConnected ? 'Online' : 'Offline'}
						</div>
					</div>
				</div>
			</header>

			{/* Main Content */}
			<main className="flex-1 max-w-4xl mx-auto w-full px-4 py-6 space-y-6">
				{/* Voice Assistant Card */}
				<div className="bg-surface-900/50 border border-surface-800 rounded-2xl p-6">
					<div className="flex items-center gap-6">
						{/* Orb */}
						<button
							onClick={toggleListening}
							disabled={isDisabled}
							className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 ${
								effectiveState === 'listening'
									? 'bg-red-500 shadow-lg shadow-red-500/30 scale-105'
									: effectiveState === 'thinking'
										? 'bg-purple-500 shadow-lg shadow-purple-500/30 animate-pulse'
										: effectiveState === 'speaking'
											? 'bg-green-500 shadow-lg shadow-green-500/30'
											: isDisabled
												? 'bg-surface-800 cursor-not-allowed'
												: 'bg-accent-500 hover:bg-accent-400 hover:scale-105 shadow-lg shadow-accent-500/20'
							}`}
						>
							{effectiveState === 'listening' && (
								<span className="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-30" />
							)}
							<svg
								className="w-8 h-8 text-white relative z-10"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
							>
								{effectiveState === 'listening' ? (
									<rect
										x="6"
										y="6"
										width="12"
										height="12"
										rx="2"
										fill="currentColor"
									/>
								) : (
									<path
										strokeLinecap="round"
										strokeLinejoin="round"
										strokeWidth={2}
										d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
									/>
								)}
							</svg>
						</button>

						<div className="flex-1">
							<p
								className={`text-lg font-medium ${
									effectiveState === 'listening'
										? 'text-red-400'
										: effectiveState === 'thinking'
											? 'text-purple-400'
											: effectiveState === 'speaking'
												? 'text-green-400'
												: 'text-surface-300'
								}`}
							>
								{getStateLabel()}
							</p>
							{selectedVoice && effectiveState === 'idle' && (
								<p className="text-surface-500 text-xs mt-0.5">
									Voice: {selectedVoice.name} ({selectedVoice.description})
								</p>
							)}
							{speechRecognition.interimTranscript && (
								<p className="text-surface-400 text-sm italic mt-1">
									"{speechRecognition.interimTranscript}"
								</p>
							)}
							{lastResponse && (
								<p className={`text-sm mt-1 line-clamp-2 ${
									effectiveState === 'speaking' ? 'text-surface-300' : 'text-surface-500'
								}`}>
									{lastResponse}
								</p>
							)}
						</div>
					</div>

					{/* Text Input */}
					<form onSubmit={handleTextSubmit} className="mt-4 flex gap-3">
						<input
							type="text"
							value={textInput}
							onChange={e => setTextInput(e.target.value)}
							placeholder="Or type a command... (e.g., 'Add meeting at 3pm')"
							disabled={!isConnected || effectiveState === 'thinking' || effectiveState === 'speaking'}
							className="flex-1 px-4 py-3 bg-surface-800/50 border border-surface-700 rounded-xl text-surface-100 placeholder-surface-500 focus:outline-none focus:border-accent-500/50 focus:ring-2 focus:ring-accent-500/20 disabled:opacity-50"
						/>
						<button
							type="submit"
							disabled={
								!isConnected || !textInput.trim() || effectiveState === 'thinking' || effectiveState === 'speaking'
							}
							className="px-5 py-3 bg-accent-500 hover:bg-accent-400 text-white font-medium rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
						>
							Send
						</button>
					</form>
				</div>

				{/* Error Toast */}
				{displayError && (
					<div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 flex items-center gap-3 text-red-400 animate-in slide-in-from-top-2">
						<svg
							className="w-5 h-5 flex-shrink-0"
							fill="none"
							viewBox="0 0 24 24"
							stroke="currentColor"
						>
							<path
								strokeLinecap="round"
								strokeLinejoin="round"
								strokeWidth={2}
								d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
							/>
						</svg>
						<span className="text-sm flex-1">{displayError}</span>
						<button
							onClick={() => setError(null)}
							className="p-1 hover:bg-red-500/20 rounded"
						>
							<svg
								className="w-4 h-4"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
							>
								<path
									strokeLinecap="round"
									strokeLinejoin="round"
									strokeWidth={2}
									d="M6 18L18 6M6 6l12 12"
								/>
							</svg>
						</button>
					</div>
				)}

				{/* Day Navigation */}
				<section>
					<div className="flex items-center justify-between mb-4">
						<div className="flex items-center gap-2">
							<button
								onClick={goToPreviousDay}
								className="p-2 hover:bg-surface-800 rounded-lg transition-colors"
								title="Previous day"
							>
								<svg className="w-5 h-5 text-surface-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
									<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
								</svg>
							</button>
							<h2 className="text-xl font-semibold text-surface-100 min-w-[140px] text-center">
								{formatSelectedDate()}
							</h2>
							<button
								onClick={goToNextDay}
								className="p-2 hover:bg-surface-800 rounded-lg transition-colors"
								title="Next day"
							>
								<svg className="w-5 h-5 text-surface-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
									<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
								</svg>
							</button>
							{!isToday && (
								<button
									onClick={goToToday}
									className="ml-2 px-3 py-1 text-xs font-medium text-accent-400 hover:bg-accent-500/10 rounded-lg transition-colors"
								>
									Today
								</button>
							)}
						</div>
						<div className="flex items-center gap-3">
							<span className="text-sm text-surface-500">
								{selectedDateTasks.filter(t => !t.completed).length} remaining
							</span>
							<button
								onClick={openAddForm}
								className="flex items-center gap-2 px-3 py-1.5 bg-accent-500 hover:bg-accent-400 text-white text-sm font-medium rounded-lg transition-colors"
							>
								<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
									<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
								</svg>
								Add Task
							</button>
						</div>
					</div>

					{/* Date indicator */}
					<p className="text-xs text-surface-600 mb-3">{dayjs(selectedDate).format('dddd, MMMM D, YYYY')}</p>

					{selectedDateTasks.length === 0 ? (
						<div className="bg-surface-900/30 border border-surface-800/50 rounded-xl p-8 text-center">
							<div className="w-12 h-12 rounded-full bg-surface-800 flex items-center justify-center mx-auto mb-3">
								<svg
									className="w-6 h-6 text-surface-500"
									fill="none"
									viewBox="0 0 24 24"
									stroke="currentColor"
								>
									<path
										strokeLinecap="round"
										strokeLinejoin="round"
										strokeWidth={2}
										d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
									/>
								</svg>
							</div>
							<p className="text-surface-400">No tasks for {formatSelectedDate().toLowerCase()}</p>
							<p className="text-surface-500 text-sm mt-1">
								Click "Add Task" or use voice to add one
							</p>
						</div>
					) : (
						<div className="space-y-2">
							{selectedDateTasks.map(task => (
								<TaskItem
									key={task.id}
									task={task}
									onToggleComplete={handleToggleComplete}
									onEdit={openEditForm}
									onDelete={handleDeleteTask}
									formatTime={formatTime}
								/>
							))}
						</div>
					)}
				</section>
			</main>

			{/* Quick Tips */}
			<footer className="border-t border-surface-800 bg-surface-900/30 py-4">
				<div className="max-w-4xl mx-auto px-4">
					<p className="text-xs text-surface-500 text-center">
						Try: "Add call mom tomorrow at 2pm" | "Remind me to stretch in 5 minutes" | "What do I have today?" | "Mark task 1 as done"
					</p>
				</div>
			</footer>

			{/* Add/Edit Task Modal */}
			{showAddForm && (
				<div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
					<div className="bg-surface-900 border border-surface-700 rounded-2xl w-full max-w-md">
						<div className="flex items-center justify-between p-4 border-b border-surface-800">
							<h3 className="text-lg font-semibold text-surface-100">
								{editingTask ? 'Edit Task' : 'Add Task'}
							</h3>
							<button
								onClick={closeForm}
								className="p-1 hover:bg-surface-800 rounded-lg transition-colors"
							>
								<svg className="w-5 h-5 text-surface-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
									<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
								</svg>
							</button>
						</div>
						<form onSubmit={handleFormSubmit} className="p-4 space-y-4">
							<div>
								<label className="block text-sm font-medium text-surface-300 mb-1">
									Title *
								</label>
								<input
									type="text"
									value={formData.title}
									onChange={e => setFormData({ ...formData, title: e.target.value })}
									placeholder="What needs to be done?"
									className="w-full px-3 py-2 bg-surface-800 border border-surface-700 rounded-lg text-surface-100 placeholder-surface-500 focus:outline-none focus:border-accent-500"
									autoFocus
									required
								/>
							</div>
							<div className="grid grid-cols-2 gap-3">
								<div>
									<label className="block text-sm font-medium text-surface-300 mb-1">
										Date *
									</label>
									<input
										type="date"
										value={formData.dueDate}
										onChange={e => setFormData({ ...formData, dueDate: e.target.value })}
										className="w-full px-3 py-2 bg-surface-800 border border-surface-700 rounded-lg text-surface-100 focus:outline-none focus:border-accent-500"
										required
									/>
								</div>
								<div>
									<label className="block text-sm font-medium text-surface-300 mb-1">
										Time
									</label>
									<input
										type="time"
										value={formData.dueTime}
										onChange={e => setFormData({ ...formData, dueTime: e.target.value })}
										className="w-full px-3 py-2 bg-surface-800 border border-surface-700 rounded-lg text-surface-100 focus:outline-none focus:border-accent-500"
									/>
								</div>
							</div>
							<div>
								<label className="block text-sm font-medium text-surface-300 mb-1">
									Description
								</label>
								<textarea
									value={formData.description}
									onChange={e => setFormData({ ...formData, description: e.target.value })}
									placeholder="Add some details..."
									rows={3}
									className="w-full px-3 py-2 bg-surface-800 border border-surface-700 rounded-lg text-surface-100 placeholder-surface-500 focus:outline-none focus:border-accent-500 resize-none"
								/>
							</div>
							<div className="flex gap-3 pt-2">
								<button
									type="button"
									onClick={closeForm}
									className="flex-1 px-4 py-2 border border-surface-700 text-surface-300 rounded-lg hover:bg-surface-800 transition-colors"
								>
									Cancel
								</button>
								<button
									type="submit"
									className="flex-1 px-4 py-2 bg-accent-500 text-white rounded-lg hover:bg-accent-400 transition-colors"
								>
									{editingTask ? 'Save Changes' : 'Add Task'}
								</button>
							</div>
						</form>
					</div>
				</div>
			)}
		</div>
	)
}

function TaskItem({
	task,
	onToggleComplete,
	onEdit,
	onDelete,
	formatTime
}: {
	task: Task
	onToggleComplete: (task: Task) => void
	onEdit: (task: Task) => void
	onDelete: (taskId: number) => void
	formatTime: (time: string | null) => string | null
}) {
	return (
		<div
			className={`group flex items-center gap-4 p-4 rounded-xl border transition-all ${
				task.completed
					? 'bg-surface-900/20 border-surface-800/30'
					: 'bg-surface-900/50 border-surface-800 hover:border-surface-700'
			}`}
		>
			<button
				onClick={() => onToggleComplete(task)}
				className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors flex-shrink-0 ${
					task.completed
						? 'bg-green-500 border-green-500 text-white'
						: 'border-surface-600 hover:border-accent-500 text-transparent hover:text-accent-500'
				}`}
			>
				<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
					<path
						strokeLinecap="round"
						strokeLinejoin="round"
						strokeWidth={2}
						d="M5 13l4 4L19 7"
					/>
				</svg>
			</button>

			<div className="flex-1 min-w-0">
				<p
					className={`font-medium ${task.completed ? 'text-surface-500 line-through' : 'text-surface-100'}`}
				>
					{task.title}
				</p>
				{task.description && (
					<p className="text-sm text-surface-500 truncate">{task.description}</p>
				)}
			</div>

			{task.due_time && (
				<span
					className={`text-sm font-mono ${task.completed ? 'text-surface-600' : 'text-surface-400'}`}
				>
					{formatTime(task.due_time)}
				</span>
			)}

			{/* Action buttons */}
			<div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
				<button
					onClick={() => onEdit(task)}
					className="p-1.5 hover:bg-surface-700 rounded-lg transition-colors"
					title="Edit task"
				>
					<svg className="w-4 h-4 text-surface-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
						<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
					</svg>
				</button>
				<button
					onClick={() => onDelete(task.id)}
					className="p-1.5 hover:bg-red-500/20 rounded-lg transition-colors"
					title="Delete task"
				>
					<svg className="w-4 h-4 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
						<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
					</svg>
				</button>
			</div>

			<span className="text-xs text-surface-600 opacity-0 group-hover:opacity-100 transition-opacity">
				ID:{task.id}
			</span>
		</div>
	)
}
