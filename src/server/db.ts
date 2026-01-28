import { Database } from 'bun:sqlite'
import dayjs from 'dayjs'

const db = new Database('tasks.db')

// Initialize the database schema
db.run(`
	CREATE TABLE IF NOT EXISTS tasks (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		title TEXT NOT NULL,
		description TEXT,
		due_date TEXT NOT NULL,
		due_time TEXT,
		completed INTEGER DEFAULT 0,
		created_at TEXT DEFAULT CURRENT_TIMESTAMP
	)
`)

db.run(`
	CREATE TABLE IF NOT EXISTS reminders (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		task TEXT NOT NULL,
		trigger_at INTEGER NOT NULL,
		triggered INTEGER DEFAULT 0,
		created_at TEXT DEFAULT CURRENT_TIMESTAMP
	)
`)

export interface Task {
	id: number
	title: string
	description: string | null
	due_date: string // YYYY-MM-DD
	due_time: string | null // HH:MM
	completed: boolean
	created_at: string
}

interface TaskRow {
	id: number
	title: string
	description: string | null
	due_date: string
	due_time: string | null
	completed: number
	created_at: string
}

function rowToTask(row: TaskRow): Task {
	return {
		...row,
		completed: row.completed === 1
	}
}

export function getAllTasks(): Task[] {
	const rows = db.query('SELECT * FROM tasks ORDER BY due_date, due_time').all() as TaskRow[]
	return rows.map(rowToTask)
}

export function getTasksByDate(date: string): Task[] {
	const rows = db
		.query('SELECT * FROM tasks WHERE due_date = ? ORDER BY due_time')
		.all(date) as TaskRow[]
	return rows.map(rowToTask)
}

export function getTodayTasks(): Task[] {
	const today = dayjs().format('YYYY-MM-DD')
	return getTasksByDate(today)
}

export function getUpcomingTasks(days = 7): Task[] {
	const today = dayjs()
	const endDate = today.add(days, 'day')

	const rows = db
		.query(
			'SELECT * FROM tasks WHERE due_date >= ? AND due_date <= ? ORDER BY due_date, due_time'
		)
		.all(today.format('YYYY-MM-DD'), endDate.format('YYYY-MM-DD')) as TaskRow[]
	return rows.map(rowToTask)
}

export function addTask(
	title: string,
	dueDate: string,
	dueTime?: string,
	description?: string
): Task {
	const result = db
		.query(
			'INSERT INTO tasks (title, description, due_date, due_time) VALUES (?, ?, ?, ?) RETURNING *'
		)
		.get(title, description || null, dueDate, dueTime || null) as TaskRow
	return rowToTask(result)
}

export function completeTask(id: number): Task | null {
	const result = db
		.query('UPDATE tasks SET completed = 1 WHERE id = ? RETURNING *')
		.get(id) as TaskRow | null
	return result ? rowToTask(result) : null
}

export function uncompleteTask(id: number): Task | null {
	const result = db
		.query('UPDATE tasks SET completed = 0 WHERE id = ? RETURNING *')
		.get(id) as TaskRow | null
	return result ? rowToTask(result) : null
}

export function deleteTask(id: number): boolean {
	const result = db.query('DELETE FROM tasks WHERE id = ? RETURNING id').get(id)
	return result !== null
}

export function updateTask(
	id: number,
	updates: { title?: string; description?: string; due_date?: string; due_time?: string }
): Task | null {
	const task = db.query('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | null
	if (!task) return null

	const newTitle = updates.title ?? task.title
	const newDescription = updates.description ?? task.description
	const newDueDate = updates.due_date ?? task.due_date
	const newDueTime = updates.due_time ?? task.due_time

	const result = db
		.query(
			'UPDATE tasks SET title = ?, description = ?, due_date = ?, due_time = ? WHERE id = ? RETURNING *'
		)
		.get(newTitle, newDescription, newDueDate, newDueTime, id) as TaskRow | null
	return result ? rowToTask(result) : null
}

export function searchTasks(query: string): Task[] {
	const rows = db
		.query(
			'SELECT * FROM tasks WHERE title LIKE ? OR description LIKE ? ORDER BY due_date, due_time'
		)
		.all(`%${query}%`, `%${query}%`) as TaskRow[]
	return rows.map(rowToTask)
}

// Reminders

export interface Reminder {
	id: number
	task: string
	trigger_at: number // Unix timestamp in ms
	triggered: boolean
	created_at: string
}

interface ReminderRow {
	id: number
	task: string
	trigger_at: number
	triggered: number
	created_at: string
}

function rowToReminder(row: ReminderRow): Reminder {
	return {
		...row,
		triggered: row.triggered === 1
	}
}

export function addReminder(task: string, delayMs: number): Reminder {
	const triggerAt = Date.now() + delayMs
	const result = db
		.query('INSERT INTO reminders (task, trigger_at) VALUES (?, ?) RETURNING *')
		.get(task, triggerAt) as ReminderRow
	return rowToReminder(result)
}

export function getPendingReminders(): Reminder[] {
	const now = Date.now()
	const rows = db
		.query('SELECT * FROM reminders WHERE triggered = 0 AND trigger_at <= ? ORDER BY trigger_at')
		.all(now) as ReminderRow[]
	return rows.map(rowToReminder)
}

export function getUpcomingReminders(): Reminder[] {
	const rows = db
		.query('SELECT * FROM reminders WHERE triggered = 0 ORDER BY trigger_at')
		.all() as ReminderRow[]
	return rows.map(rowToReminder)
}

export function markReminderTriggered(id: number): Reminder | null {
	const result = db
		.query('UPDATE reminders SET triggered = 1 WHERE id = ? RETURNING *')
		.get(id) as ReminderRow | null
	return result ? rowToReminder(result) : null
}

export function deleteReminder(id: number): boolean {
	const result = db.query('DELETE FROM reminders WHERE id = ? RETURNING id').get(id)
	return result !== null
}
