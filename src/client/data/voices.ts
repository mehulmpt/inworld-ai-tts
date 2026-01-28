export interface Voice {
	id: string
	name: string
	description: string
}

export const voices: Voice[] = [
	{
		id: 'Ashley',
		name: 'Ashley',
		description: 'Warm female'
	},
	{
		id: 'Hades',
		name: 'Hades',
		description: 'Deep male'
	},
	{
		id: 'Alex',
		name: 'Alex',
		description: 'Energetic'
	},
	{
		id: 'Sarah',
		name: 'Sarah',
		description: 'Friendly female'
	},
	{
		id: 'Theodore',
		name: 'Theodore',
		description: 'Sophisticated male'
	}
]

export const DEFAULT_VOICE_ID = 'Ashley'

export const VOICE_STORAGE_KEY = 'voice-agent-voice-id'
