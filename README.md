# Inworld Voice Agent

A real-time AI voice assistant powered by Claude and Inworld's text-to-speech API. Features proactive voice reminders that can "call" you directly through your Mac speakers.

## Features

- **Voice Conversations** - Talk naturally with an AI assistant using your microphone
- **Multiple Voices** - Choose from 5 different Inworld voices (Ashley, Hades, Alex, Sarah, Theodore)
- **Proactive Reminders** - Set voice reminders that play through your Mac speakers even when the browser is minimized
- **macOS Notifications** - Get visual notifications when reminders fire, click to return to the app

## Prerequisites

- [Bun](https://bun.sh/) runtime
- macOS (for proactive audio playback via `afplay`)
- [terminal-notifier](https://github.com/julienXX/terminal-notifier) for clickable notifications
- Inworld API credentials

### Install terminal-notifier

**Required** for click-to-open notifications:

```bash
brew install terminal-notifier
```

Without this, notifications will still appear but clicking them won't open the app.

## Setup

1. **Clone and install dependencies:**

```bash
cd inworld-voice-agent
bun install
```

2. **Configure environment variables:**

Create a `.env` file:

```env
INWORLD_API_KEY=your_api_key
INWORLD_API_SECRET=your_api_secret
INWORLD_WORKSPACE_ID=your_workspace_id
PORT=3000
```

3. **Build and run:**

```bash
bun run build
bun run start
```

Or for development with hot reload:

```bash
bun run dev
```

4. **Open the app:**

Navigate to http://localhost:3000

## Usage

### Voice Chat

1. Click the microphone button or type in the text field
2. Speak naturally - the AI will respond with voice
3. Use the voice selector dropdown to change voices

### Setting Reminders

Say something like:
- "Remind me to take a break in 5 minutes"
- "Remind me to check my email in 30 seconds"
- "Set a reminder for stretching in 2 minutes"

The AI will confirm the reminder. When the time comes:
1. A macOS notification appears (click to open the app)
2. 1.5 seconds later, the AI speaks the reminder through your Mac speakers

**This works even when the browser is minimized or you're in another app.**

## Demo Script

For showcasing the proactive reminders feature:

```
You: "Hey, remind me to check my email in 30 seconds"
Agent: "Got it! I'll remind you in 30 seconds."

*Minimize browser, switch to another app*

*30 seconds later:*
- macOS notification appears: "Voice Agent Reminder"
- Mac speakers: "Hey! Time to check your email!"
- Click notification to return to the app
```

## Tech Stack

- **Runtime:** Bun
- **Backend:** Elysia (WebSocket server)
- **Frontend:** React 19 + Tailwind CSS
- **AI:** Claude (via CLI)
- **TTS:** Inworld AI
- **Build:** Vite

## Project Structure

```
src/
├── server/
│   ├── index.ts          # WebSocket server & main app
│   ├── claude.ts         # Claude AI integration + intent detection
│   ├── tts.ts            # Inworld text-to-speech
│   ├── auth.ts           # Inworld API authentication
│   ├── reminders.ts      # Reminder storage & scheduler
│   ├── proactiveCall.ts  # Mac audio playback & notifications
│   ├── schemas.ts        # Zod validation schemas
│   └── env.ts            # Environment variables
├── client/
│   ├── components/
│   │   ├── VoiceAgent.tsx    # Main UI component
│   │   └── VoiceSelector.tsx # Voice dropdown
│   ├── hooks/
│   │   ├── useWebSocket.ts        # WebSocket connection
│   │   ├── useSpeechRecognition.ts # Browser speech-to-text
│   │   └── useAudioPlayer.ts      # Audio playback
│   └── data/
│       └── voices.ts     # Voice definitions
```

## Troubleshooting

### Notifications not appearing

1. Go to **System Settings > Notifications**
2. Find **terminal-notifier** (or **Terminal** if using fallback)
3. Enable **Allow Notifications**
4. Set alert style to **Banners** or **Alerts**

### Microphone not working

- Use Chrome or Edge (Safari has limited speech recognition support)
- Allow microphone permissions when prompted

### No audio playback

- Check that your Mac's volume is up
- Ensure no other app is exclusively using audio output
