import { Alert } from 'react-bootstrap'
import { usePage } from '@inertiajs/react'

export default function FormErrors({ errors: clientErrors } = {}) {
  const serverErrors = usePage().props.errors ?? {}
  const messages = []
  const seen = new Set()

  const addMessage = (field, raw) => {
    let msg = ''
    if (typeof raw === 'string') {
      msg = raw
    } else if (Array.isArray(raw)) {
      msg = raw.find(Boolean) || ''
    } else if (raw && typeof raw === 'object' && typeof raw.message === 'string') {
      msg = raw.message
    }
    msg = String(msg || '').trim()
    if (!msg && field) {
      msg = `Invalid value for ${field.replace(/_/g, ' ')}`
    }
    if (msg && !seen.has(msg)) {
      seen.add(msg)
      messages.push({ key: `${field}-${messages.length}`, msg })
    }
  }

  Object.entries(serverErrors).forEach(([field, val]) => {
    if (val) addMessage(field, val)
  })
  if (clientErrors && typeof clientErrors === 'object') {
    Object.entries(clientErrors).forEach(([field, val]) => {
      if (val) addMessage(field, val)
    })
  }

  if (messages.length === 0) return null

  return (
    <Alert variant="danger" dismissible className="py-2">
      <div className="fw-semibold small mb-1">
        <i className="bi bi-exclamation-triangle me-1"></i>
        Please fix the following {messages.length === 1 ? 'error' : 'errors'}:
      </div>
      <ul className="mb-0 small" style={{ paddingLeft: '1.2rem' }}>
        {messages.map(({ key, msg }) => (
          <li key={key}>{msg}</li>
        ))}
      </ul>
    </Alert>
  )
}
