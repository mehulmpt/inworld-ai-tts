import { z } from 'zod'

const envSchema = z.object({
	PORT: z.coerce.number().int().positive().default(3000),
	INWORLD_API_KEY: z.string().min(1, 'INWORLD_API_KEY is required'),
	INWORLD_API_SECRET: z.string().min(1, 'INWORLD_API_SECRET is required'),
	INWORLD_WORKSPACE_ID: z.string().min(1, 'INWORLD_WORKSPACE_ID is required')
})

const envResult = envSchema.safeParse(process.env)

if (!envResult.success) {
	console.error('Environment validation failed:')
	for (const error of envResult.error.errors) {
		console.error(`  - ${error.path.join('.')}: ${error.message}`)
	}
	console.error('\nPlease set the required environment variables.')
	process.exit(1)
}

export const env = envResult.data
