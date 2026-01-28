import { synthesizeSpeech } from './tts'
import { getJwtToken } from './auth'
import { env } from './env'
import { unlink } from 'node:fs/promises'

/**
 * Proactive voice call - plays audio directly through Mac speakers
 * and shows a macOS notification, without any browser interaction.
 */
export async function proactiveCall(message: string, voiceId: string): Promise<void> {
	console.log(`[ProactiveCall] Generating TTS for: "${message}"`)

	// Get JWT token for Inworld API
	const jwtToken = await getJwtToken(
		env.INWORLD_API_KEY,
		env.INWORLD_API_SECRET,
		env.INWORLD_WORKSPACE_ID
	)

	// Generate speech audio
	const audioBuffer = await synthesizeSpeech(message, jwtToken, { voiceId })

	// Write to temp WAV file
	const tempFile = `/tmp/reminder-${Date.now()}.wav`
	await Bun.write(tempFile, audioBuffer)
	console.log(`[ProactiveCall] Written audio to ${tempFile}`)

	// Show macOS notification first (without sound since we play our own audio)
	// Use terminal-notifier if available (supports click-to-open), fallback to osascript
	// Add ?voice=1 to auto-enable voice mode when clicking the notification
	const appUrl = `http://localhost:${env.PORT}?voice=1`
	const escapedMessage = message.replace(/"/g, '\\"').replace(/'/g, "'\\''")

	let notificationShown = false

	// Try terminal-notifier first (click opens the app)
	try {
		const terminalNotifierProc = Bun.spawn(
			[
				'terminal-notifier',
				'-title',
				'Voice Agent Reminder',
				'-subtitle',
				'Click to open',
				'-message',
				message,
				'-open',
				appUrl,
				'-ignoreDnD'
			],
			{
				stdout: 'pipe',
				stderr: 'pipe'
			}
		)

		const tnExit = await terminalNotifierProc.exited
		if (tnExit === 0) {
			console.log(`[ProactiveCall] Notification shown (terminal-notifier)`)
			notificationShown = true
		}
	} catch {
		// terminal-notifier not installed, will use fallback
	}

	// Fallback to osascript (no click action, but still shows notification)
	if (!notificationShown) {
		console.log(`[ProactiveCall] Using osascript fallback for notification`)
		const notificationScript = `display notification "${escapedMessage}" with title "Voice Agent Reminder" subtitle "Incoming reminder"`
		const notificationProc = Bun.spawn(['osascript', '-e', notificationScript], {
			stdout: 'pipe',
			stderr: 'pipe'
		})
		const notifExit = await notificationProc.exited
		if (notifExit !== 0) {
			const stderr = await new Response(notificationProc.stderr).text()
			console.error(`[ProactiveCall] Notification failed: ${stderr}`)
		} else {
			console.log(`[ProactiveCall] Notification shown (osascript)`)
		}
	}

	// Wait 1.5 seconds so user sees the notification before audio plays
	await Bun.sleep(1500)

	// Play audio through Mac speakers
	console.log(`[ProactiveCall] Playing audio...`)
	const playProc = Bun.spawn(['afplay', tempFile], {
		stdout: 'inherit',
		stderr: 'inherit'
	})

	const exitCode = await playProc.exited
	if (exitCode !== 0) {
		console.error(`[ProactiveCall] afplay exited with code ${exitCode}`)
	}

	// Clean up temp file
	try {
		await unlink(tempFile)
		console.log(`[ProactiveCall] Cleaned up ${tempFile}`)
	} catch {
		// Ignore cleanup errors
	}

	console.log(`[ProactiveCall] Done`)
}
