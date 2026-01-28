import { useState, useCallback, useRef, useEffect } from 'react'

export interface Task {
	id: number
	title: string
	description: string | null
	due_date: string
	due_time: string | null
	completed: boolean
	created_at: string
}

export interface Message {
	type: 'transcript' | 'response' | 'audio' | 'error' | 'tasks' | 'getTasks' | 'addTask' | 'updateTask' | 'completeTask' | 'uncompleteTask' | 'deleteTask'
	text?: string
	audio?: string
	voiceId?: string
	today?: Task[]
	upcoming?: Task[]
	taskId?: number
	title?: string
	dueDate?: string
	dueTime?: string | null
	description?: string | null
}

export interface UseWebSocketResult {
	isConnected: boolean
	sendMessage: (message: Message) => void
	lastMessage: Message | null
	todayTasks: Task[]
	upcomingTasks: Task[]
	connect: () => void
	disconnect: () => void
	addTask: (title: string, dueDate: string, dueTime?: string, description?: string) => void
	updateTask: (taskId: number, updates: { title?: string; dueDate?: string; dueTime?: string | null; description?: string | null }) => void
	completeTask: (taskId: number) => void
	uncompleteTask: (taskId: number) => void
	deleteTask: (taskId: number) => void
}

export function useWebSocket(
	url: string,
	onMessage?: (message: Message) => void
): UseWebSocketResult {
	const [isConnected, setIsConnected] = useState(false)
	const [lastMessage, setLastMessage] = useState<Message | null>(null)
	const [todayTasks, setTodayTasks] = useState<Task[]>([])
	const [upcomingTasks, setUpcomingTasks] = useState<Task[]>([])

	const wsRef = useRef<WebSocket | null>(null)
	const onMessageRef = useRef(onMessage)
	const reconnectTimeoutRef = useRef<number | null>(null)

	useEffect(() => {
		onMessageRef.current = onMessage
	}, [onMessage])

	const connect = useCallback(() => {
		if (wsRef.current?.readyState === WebSocket.OPEN) return

		const ws = new WebSocket(url)

		ws.onopen = () => {
			setIsConnected(true)
			console.log('WebSocket connected')
		}

		ws.onmessage = event => {
			try {
				const message: Message = JSON.parse(event.data)
				console.log('[WebSocket] Received:', message.type, message)

				// Handle task updates
				if (message.type === 'tasks') {
					console.log('[WebSocket] Updating tasks - today:', message.today?.length, 'upcoming:', message.upcoming?.length)
					setTodayTasks(message.today ?? [])
					setUpcomingTasks(message.upcoming ?? [])
					return
				}

				setLastMessage(message)
				onMessageRef.current?.(message)
			} catch (e) {
				console.error('Failed to parse WebSocket message:', e)
			}
		}

		ws.onclose = () => {
			setIsConnected(false)
			console.log('WebSocket disconnected')

			// Auto-reconnect after 2 seconds
			reconnectTimeoutRef.current = window.setTimeout(() => {
				connect()
			}, 2000)
		}

		ws.onerror = error => {
			console.error('WebSocket error:', error)
		}

		wsRef.current = ws
	}, [url])

	const disconnect = useCallback(() => {
		if (reconnectTimeoutRef.current) {
			clearTimeout(reconnectTimeoutRef.current)
			reconnectTimeoutRef.current = null
		}
		if (wsRef.current) {
			wsRef.current.close()
			wsRef.current = null
		}
	}, [])

	const sendMessage = useCallback((message: Message) => {
		if (wsRef.current?.readyState === WebSocket.OPEN) {
			wsRef.current.send(JSON.stringify(message))
		} else {
			console.warn('WebSocket not connected, cannot send message')
		}
	}, [])

	const addTaskFn = useCallback(
		(title: string, dueDate: string, dueTime?: string, description?: string) => {
			sendMessage({ type: 'addTask', title, dueDate, dueTime, description })
		},
		[sendMessage]
	)

	const updateTaskFn = useCallback(
		(taskId: number, updates: { title?: string; dueDate?: string; dueTime?: string | null; description?: string | null }) => {
			sendMessage({ type: 'updateTask', taskId, ...updates })
		},
		[sendMessage]
	)

	const completeTaskFn = useCallback(
		(taskId: number) => {
			sendMessage({ type: 'completeTask', taskId })
		},
		[sendMessage]
	)

	const uncompleteTaskFn = useCallback(
		(taskId: number) => {
			sendMessage({ type: 'uncompleteTask', taskId })
		},
		[sendMessage]
	)

	const deleteTaskFn = useCallback(
		(taskId: number) => {
			sendMessage({ type: 'deleteTask', taskId })
		},
		[sendMessage]
	)

	useEffect(() => {
		connect()
		return () => disconnect()
	}, [connect, disconnect])

	return {
		isConnected,
		sendMessage,
		lastMessage,
		todayTasks,
		upcomingTasks,
		connect,
		disconnect,
		addTask: addTaskFn,
		updateTask: updateTaskFn,
		completeTask: completeTaskFn,
		uncompleteTask: uncompleteTaskFn,
		deleteTask: deleteTaskFn
	}
}
