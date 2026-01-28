import { z } from 'zod'

// All possible incoming message types
export const incomingMessageSchema = z.discriminatedUnion('type', [
	z.object({
		type: z.literal('transcript'),
		text: z.string().min(1, 'Text cannot be empty'),
		voiceId: z.string().optional()
	}),
	z.object({
		type: z.literal('getTasks')
	}),
	z.object({
		type: z.literal('addTask'),
		title: z.string().min(1),
		dueDate: z.string(),
		dueTime: z.string().optional(),
		description: z.string().optional()
	}),
	z.object({
		type: z.literal('updateTask'),
		taskId: z.number(),
		title: z.string().optional(),
		dueDate: z.string().optional(),
		dueTime: z.string().nullable().optional(),
		description: z.string().nullable().optional()
	}),
	z.object({
		type: z.literal('completeTask'),
		taskId: z.number()
	}),
	z.object({
		type: z.literal('uncompleteTask'),
		taskId: z.number()
	}),
	z.object({
		type: z.literal('deleteTask'),
		taskId: z.number()
	})
])

export type IncomingMessage = z.infer<typeof incomingMessageSchema>

// All possible outgoing message types
export const outgoingMessageSchema = z.discriminatedUnion('type', [
	z.object({
		type: z.literal('response'),
		text: z.string()
	}),
	z.object({
		type: z.literal('audio'),
		audio: z.string() // base64 encoded
	}),
	z.object({
		type: z.literal('error'),
		text: z.string()
	}),
	z.object({
		type: z.literal('tasks'),
		today: z.array(z.object({
			id: z.number(),
			title: z.string(),
			description: z.string().nullable(),
			due_date: z.string(),
			due_time: z.string().nullable(),
			completed: z.boolean(),
			created_at: z.string()
		})),
		upcoming: z.array(z.object({
			id: z.number(),
			title: z.string(),
			description: z.string().nullable(),
			due_date: z.string(),
			due_time: z.string().nullable(),
			completed: z.boolean(),
			created_at: z.string()
		}))
	})
])

export type OutgoingMessage = z.infer<typeof outgoingMessageSchema>
