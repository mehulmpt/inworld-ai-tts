import { proactiveCall } from './proactiveCall'
import {
	addReminder as dbAddReminder,
	getPendingReminders,
	getUpcomingReminders,
	markReminderTriggered,
	deleteReminder as dbDeleteReminder,
	type Reminder
} from './db'

let schedulerInterval: ReturnType<typeof setInterval> | null = null

export function addReminder(task: string, delayMs: number, voiceId: string): Reminder {
	const reminder = dbAddReminder(task, delayMs)
	const dueAt = new Date(reminder.trigger_at)
	console.log(
		`[Reminders] Added reminder "${task}" (ID:${reminder.id}) due at ${dueAt.toLocaleTimeString()}`
	)
	// Store voiceId in a separate map since DB doesn't track it
	voiceIdMap.set(reminder.id, voiceId)
	return reminder
}

// Map reminder IDs to voice IDs (not stored in DB)
const voiceIdMap = new Map<number, string>()
const DEFAULT_VOICE = 'Ashley'

export function cancelReminder(id: number): boolean {
	const deleted = dbDeleteReminder(id)
	if (deleted) {
		voiceIdMap.delete(id)
		console.log(`[Reminders] Cancelled reminder ${id}`)
	}
	return deleted
}

export function getActiveReminders(): Reminder[] {
	return getUpcomingReminders()
}

async function checkDueReminders(): Promise<void> {
	const dueReminders = getPendingReminders()

	for (const reminder of dueReminders) {
		console.log(`[Reminders] Firing reminder: "${reminder.task}" (ID:${reminder.id})`)

		// Mark as triggered before executing
		markReminderTriggered(reminder.id)

		// Get voice ID or use default
		const voiceId = voiceIdMap.get(reminder.id) || DEFAULT_VOICE
		voiceIdMap.delete(reminder.id)

		// Generate a friendly reminder message
		const message = `Hey! Time to ${reminder.task}!`

		try {
			await proactiveCall(message, voiceId)
			console.log(`[Reminders] Successfully delivered reminder: "${reminder.task}"`)
		} catch (error) {
			console.error(`[Reminders] Failed to deliver reminder:`, error)
		}
	}
}

export function startReminderScheduler(): void {
	if (schedulerInterval) {
		console.log('[Reminders] Scheduler already running')
		return
	}

	console.log('[Reminders] Starting scheduler (checking every 5 seconds)')
	schedulerInterval = setInterval(() => {
		void checkDueReminders()
	}, 5000)
}

export function stopReminderScheduler(): void {
	if (schedulerInterval) {
		clearInterval(schedulerInterval)
		schedulerInterval = null
		console.log('[Reminders] Scheduler stopped')
	}
}

export type { Reminder }
