import { Elysia } from 'elysia'
import { staticPlugin } from '@elysiajs/static'
import { askClaude, type ConversationMessage } from './claude'
import { synthesizeSpeech } from './tts'
import { getJwtToken } from './auth'
import { env } from './env'
import { incomingMessageSchema, type OutgoingMessage } from './schemas'
import { startReminderScheduler, addReminder } from './reminders'
import {
	getTodayTasks,
	getUpcomingTasks,
	addTask,
	completeTask,
	uncompleteTask,
	deleteTask,
	updateTask,
	type Task
} from './db'

// Store conversation history per connection (limited to last 20 exchanges)
const MAX_HISTORY_LENGTH = 40 // 20 exchanges = 40 messages
const conversations = new Map<unknown, ConversationMessage[]>()

// Default voice if none specified
const DEFAULT_VOICE_ID = 'Ashley'

// Start the reminder scheduler
startReminderScheduler()

function sendTasks(ws: { send: (data: string) => void }) {
	const today = getTodayTasks()
	const upcoming = getUpcomingTasks(7)
	ws.send(
		JSON.stringify({
			type: 'tasks',
			today,
			upcoming
		})
	)
}

function sendError(ws: { send: (data: string) => void }, text: string) {
	ws.send(
		JSON.stringify({
			type: 'error',
			text
		} satisfies OutgoingMessage)
	)
}

const _app = new Elysia()
	.use(
		staticPlugin({
			assets: 'dist',
			prefix: '/'
		})
	)
	.ws('/ws', {
		open(ws) {
			conversations.set(ws, [])
			// Send initial task list
			sendTasks(ws)
		},
		close(ws) {
			conversations.delete(ws)
		},
		async message(ws, rawMessage) {
			try {
				const parsed = typeof rawMessage === 'string' ? JSON.parse(rawMessage) : rawMessage

				// Validate all incoming messages with schema
				const result = incomingMessageSchema.safeParse(parsed)

				if (!result.success) {
					sendError(ws, `Invalid message: ${result.error.errors.map(e => e.message).join(', ')}`)
					return
				}

				const message = result.data

				// Handle task list request
				if (message.type === 'getTasks') {
					sendTasks(ws)
					return
				}

				// Handle direct task operations from UI
				if (message.type === 'addTask') {
					try {
						addTask(message.title, message.dueDate, message.dueTime, message.description)
						sendTasks(ws)
					} catch (error) {
						sendError(ws, `Failed to add task: ${error instanceof Error ? error.message : 'Unknown error'}`)
					}
					return
				}

				if (message.type === 'updateTask') {
					try {
						updateTask(message.taskId, {
							title: message.title,
							due_date: message.dueDate,
							due_time: message.dueTime ?? undefined,
							description: message.description ?? undefined
						})
						sendTasks(ws)
					} catch (error) {
						sendError(ws, `Failed to update task: ${error instanceof Error ? error.message : 'Unknown error'}`)
					}
					return
				}

				if (message.type === 'completeTask') {
					try {
						completeTask(message.taskId)
						sendTasks(ws)
					} catch (error) {
						sendError(ws, `Failed to complete task: ${error instanceof Error ? error.message : 'Unknown error'}`)
					}
					return
				}

				if (message.type === 'uncompleteTask') {
					try {
						uncompleteTask(message.taskId)
						sendTasks(ws)
					} catch (error) {
						sendError(ws, `Failed to uncomplete task: ${error instanceof Error ? error.message : 'Unknown error'}`)
					}
					return
				}

				if (message.type === 'deleteTask') {
					try {
						deleteTask(message.taskId)
						sendTasks(ws)
					} catch (error) {
						sendError(ws, `Failed to delete task: ${error instanceof Error ? error.message : 'Unknown error'}`)
					}
					return
				}

				// Handle transcript message
				const voiceId = message.voiceId || DEFAULT_VOICE_ID
				console.log(`Received transcript: ${message.text} (voice: ${voiceId})`)

				// Get conversation history for this connection
				let history = conversations.get(ws) ?? []

				// Get response from Claude with full history
				const claudeResponse = await askClaude(history, message.text)
				console.log(`Claude response: ${claudeResponse.text}`)

				// Handle task intents if present (supports multiple actions)
				if (claudeResponse.taskIntents && claudeResponse.taskIntents.length > 0) {
					console.log(`[Task Intents] Processing ${claudeResponse.taskIntents.length} action(s)`)

					for (const intent of claudeResponse.taskIntents) {
						console.log(`[Task Intent] ${intent.action}:`, intent)

						try {
							let taskResult: Task | null = null

							switch (intent.action) {
								case 'add':
									if (intent.title && intent.dueDate) {
										taskResult = addTask(
											intent.title,
											intent.dueDate,
											intent.dueTime,
											intent.description
										)
										console.log(`[Task] Added:`, taskResult)
									}
									break

								case 'complete':
									if (intent.taskId) {
										taskResult = completeTask(intent.taskId)
										console.log(`[Task] Completed:`, taskResult)
									}
									break

								case 'delete':
									if (intent.taskId) {
										deleteTask(intent.taskId)
										console.log(`[Task] Deleted ID:`, intent.taskId)
									}
									break

								case 'reschedule':
									if (intent.taskId) {
										taskResult = updateTask(intent.taskId, {
											due_date: intent.dueDate,
											due_time: intent.dueTime
										})
										console.log(`[Task] Rescheduled:`, taskResult)
									}
									break
							}
						} catch (taskError) {
							console.error('[Task] Operation failed:', taskError)
							// Continue processing other intents even if one fails
						}
					}

					// Send updated task list after all operations
					sendTasks(ws)
				}

				// Handle reminder intent if present
				if (claudeResponse.reminderIntent) {
					const { task, delayMs } = claudeResponse.reminderIntent
					console.log(`[Reminder] Setting reminder: "${task}" in ${delayMs}ms`)
					addReminder(task, delayMs, voiceId)
				}

				// Update history with this exchange
				history.push({ role: 'user', content: message.text })
				history.push({ role: 'assistant', content: claudeResponse.text })

				// Limit history length to prevent unbounded growth
				if (history.length > MAX_HISTORY_LENGTH) {
					history = history.slice(-MAX_HISTORY_LENGTH)
				}
				conversations.set(ws, history)

				// Send text response first
				ws.send(
					JSON.stringify({
						type: 'response',
						text: claudeResponse.text
					} satisfies OutgoingMessage)
				)

				// Synthesize speech
				try {
					const jwtToken = await getJwtToken(
						env.INWORLD_API_KEY,
						env.INWORLD_API_SECRET,
						env.INWORLD_WORKSPACE_ID
					)

					const audioBuffer = await synthesizeSpeech(claudeResponse.text, jwtToken, {
						voiceId
					})
					const base64Audio = Buffer.from(audioBuffer).toString('base64')

					ws.send(
						JSON.stringify({
							type: 'audio',
							audio: base64Audio
						} satisfies OutgoingMessage)
					)
				} catch (ttsError) {
					console.error('TTS error:', ttsError)
					sendError(ws, `TTS failed: ${ttsError instanceof Error ? ttsError.message : 'Unknown error'}`)
				}
			} catch (error) {
				console.error('WebSocket message error:', error)
				sendError(ws, error instanceof Error ? error.message : 'Unknown error occurred')
			}
		}
	})
	.get('/', () => Bun.file('dist/index.html'))
	.listen(env.PORT)

console.log(`Task Manager running at http://localhost:${env.PORT}`)
