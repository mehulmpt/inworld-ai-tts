import { getTodayTasks, getUpcomingTasks, type Task } from './db'
import dayjs from 'dayjs'

export interface ConversationMessage {
	role: 'user' | 'assistant'
	content: string
}

export interface TaskIntent {
	action: 'add' | 'complete' | 'delete' | 'list' | 'reschedule'
	taskId?: number
	title?: string
	dueDate?: string
	dueTime?: string
	description?: string
}

export interface ReminderIntent {
	task: string
	delayMs: number
}

export interface ClaudeResponse {
	text: string
	taskIntents?: TaskIntent[]
	reminderIntent?: ReminderIntent
}

function formatTasksForContext(tasks: Task[]): string {
	if (tasks.length === 0) return 'No tasks.'

	return tasks
		.map(t => {
			const time = t.due_time ? ` at ${t.due_time}` : ''
			const status = t.completed ? ' [DONE]' : ''
			return `- [ID:${t.id}] ${t.title}${time}${status}`
		})
		.join('\n')
}

function buildSystemPrompt(): string {
	const todayTasks = getTodayTasks()
	const upcomingTasks = getUpcomingTasks(7)
	const today = dayjs().format('YYYY-MM-DD')
	const tomorrow = dayjs().add(1, 'day').format('YYYY-MM-DD')

	return `You are a helpful task management voice assistant. Keep responses concise and conversational since they will be spoken aloud.

TODAY'S DATE: ${today}

TODAY'S TASKS:
${formatTasksForContext(todayTasks)}

UPCOMING TASKS (next 7 days):
${formatTasksForContext(upcomingTasks)}

CAPABILITIES:
You can help users manage their tasks AND set voice reminders. When they want to perform actions, respond with JSON.

TASK ACTIONS (single action):
{"intents": [{"action": "add", "title": "task name", "dueDate": "YYYY-MM-DD", "dueTime": "HH:MM"}], "response": "your spoken response"}

MULTIPLE ACTIONS (use "intents" array for multiple operations):
{"intents": [{"action": "add", ...}, {"action": "complete", "taskId": 1}, {"action": "delete", "taskId": 2}], "response": "your spoken response"}

AVAILABLE ACTIONS:
- add: {"action": "add", "title": "...", "dueDate": "YYYY-MM-DD", "dueTime": "HH:MM"}
- complete: {"action": "complete", "taskId": <id>}
- delete: {"action": "delete", "taskId": <id>}
- reschedule: {"action": "reschedule", "taskId": <id>, "dueDate": "YYYY-MM-DD", "dueTime": "HH:MM"}

REMINDER ACTION:
{"reminder": {"task": "X", "delayMs": <milliseconds>}, "response": "Got it! I'll remind you to X in Y."}

RULES:
- For "today", use: ${today}
- For "tomorrow", use: ${tomorrow}
- If time is mentioned like "2pm", convert to "14:00"
- If no time specified for a task, omit dueTime
- Task IDs are shown in brackets like [ID:1]
- For listing/reading tasks, just speak naturally - don't use JSON
- Only use JSON format when the user wants to ADD, COMPLETE, DELETE, RESCHEDULE, or set a REMINDER
- For reminders: 30 seconds = 30000ms, 1 minute = 60000ms, 5 minutes = 300000ms
- When user requests MULTIPLE actions (e.g., "add X and Y", "delete tasks 1 and 2", "complete all"), use the intents ARRAY

EXAMPLES:
User: "Add buy groceries for tomorrow at 3pm"
Response: {"intents": [{"action": "add", "title": "buy groceries", "dueDate": "${tomorrow}", "dueTime": "15:00"}], "response": "Added buy groceries for tomorrow at 3pm"}

User: "Add call mom and schedule dentist appointment for tomorrow"
Response: {"intents": [{"action": "add", "title": "call mom", "dueDate": "${today}"}, {"action": "add", "title": "dentist appointment", "dueDate": "${tomorrow}"}], "response": "Done! I've added call mom for today and dentist appointment for tomorrow."}

User: "Mark tasks 1 and 3 as done"
Response: {"intents": [{"action": "complete", "taskId": 1}, {"action": "complete", "taskId": 3}], "response": "Done! I've marked both tasks as complete."}

User: "Delete all completed tasks" (assuming tasks 2 and 4 are completed)
Response: {"intents": [{"action": "delete", "taskId": 2}, {"action": "delete", "taskId": 4}], "response": "I've removed all completed tasks."}

User: "What do I have today?"
Response: You have 3 tasks today. First, you need to call the dentist at 9am...

User: "Remind me to stretch in 5 minutes"
Response: {"reminder": {"task": "stretch", "delayMs": 300000}, "response": "Got it! I'll remind you to stretch in 5 minutes."}`
}

export async function askClaude(
	history: ConversationMessage[],
	userMessage: string
): Promise<ClaudeResponse> {
	const conversationLines: string[] = []

	for (const msg of history) {
		if (msg.role === 'user') {
			conversationLines.push(`User: ${msg.content}`)
		} else {
			conversationLines.push(`Assistant: ${msg.content}`)
		}
	}

	conversationLines.push(`User: ${userMessage}`)

	const systemPrompt = buildSystemPrompt()
	const fullPrompt = [systemPrompt, '', ...conversationLines].join('\n\n')

	const proc = Bun.spawn(['claude', '-p', fullPrompt], {
		stdout: 'pipe',
		stderr: 'pipe'
	})

	const text = await new Response(proc.stdout).text()
	const exitCode = await proc.exited

	if (exitCode !== 0) {
		const errorText = await new Response(proc.stderr).text()
		throw new Error(`Claude CLI failed: ${errorText}`)
	}

	const trimmedText = text.trim()

	// Try to parse as JSON (task/reminder intent response)
	try {
		const parsed = JSON.parse(trimmedText)

		// Handle multiple task intents (new format)
		if (parsed.intents && Array.isArray(parsed.intents) && parsed.response) {
			return {
				text: parsed.response,
				taskIntents: parsed.intents.map((intent: Record<string, unknown>) => ({
					action: intent.action as TaskIntent['action'],
					taskId: intent.taskId as number | undefined,
					title: intent.title as string | undefined,
					dueDate: intent.dueDate as string | undefined,
					dueTime: intent.dueTime as string | undefined,
					description: intent.description as string | undefined
				}))
			}
		}

		// Handle single task intent (legacy format, convert to array)
		if (parsed.intent && parsed.response) {
			return {
				text: parsed.response,
				taskIntents: [{
					action: parsed.intent.action,
					taskId: parsed.intent.taskId,
					title: parsed.intent.title,
					dueDate: parsed.intent.dueDate,
					dueTime: parsed.intent.dueTime,
					description: parsed.intent.description
				}]
			}
		}

		// Handle reminder intent
		if (parsed.reminder && parsed.response) {
			return {
				text: parsed.response,
				reminderIntent: {
					task: parsed.reminder.task,
					delayMs: parsed.reminder.delayMs
				}
			}
		}
	} catch {
		// Not JSON, just a regular response
	}

	return { text: trimmedText }
}
